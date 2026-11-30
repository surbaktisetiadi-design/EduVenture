import { supabase } from '../config/supabaseConfig.js';
import { gameConfig } from '../config/gameConfig.js';

export class NetworkManager {
  constructor() {
    this.channel = null;
    this.roomCode = '';
    this.localId = crypto.randomUUID();
    this.userMeta = null;
  }

  async verifyTeacherToken(token) {
    const { data, error } = await supabase.rpc('verify_teacher_token', {
      input_token: token,
    });
    if (error || !data || data.length === 0) return { valid: false };
    return { valid: data[0].valid, defaultName: data[0].teacher_name };
  }

  async connect(roomCode, userMeta, callbacks) {
    this.roomCode = roomCode.toUpperCase();
    this.userMeta = userMeta;

    this.channel = supabase.channel(`eduventure-v5:${this.roomCode}`, {
      config: { presence: { key: this.localId } },
    });

    this.channel.on('presence', { event: 'sync' }, () => {
      const state = this.channel.presenceState();
      const onlineUsers = [];
      Object.entries(state).forEach(([id, presences]) => {
        if (presences.length > 0) {
          onlineUsers.push({ id, ...presences[0] });
        }
      });
      callbacks.onPresenceSync(onlineUsers);
    });

    this.channel.on('broadcast', { event: 'move' }, ({ payload }) => {
      if (payload.id !== this.localId) {
        callbacks.onRemoteMove(payload);
      }
    });

    this.channel.on('broadcast', { event: 'chat' }, ({ payload }) => {
      callbacks.onChatReceived(payload);
    });

    this.channel.on('broadcast', { event: 'teacher_cmd' }, ({ payload }) => {
      callbacks.onTeacherCommand(payload);
    });

    await this.channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.channel.track(this.userMeta);
      }
    });
  }

  sendMovement(state) {
    if (!this.channel) return;
    this.channel.send({
      type: 'broadcast',
      event: 'move',
      payload: { id: this.localId, ...state },
    });
  }

  sendChat(text) {
    if (!this.channel) return;
    this.channel.send({
      type: 'broadcast',
      event: 'chat',
      payload: { id: this.localId, name: this.userMeta.name, text },
    });
  }

  sendTeacherCommand(cmdType, data = {}) {
    if (!this.channel || this.userMeta.role !== 'teacher') return;
    this.channel.send({
      type: 'broadcast',
      event: 'teacher_cmd',
      payload: { cmdType, ...data },
    });
  }

  async updateScore(newScore) {
    this.userMeta.score = newScore;
    if (this.channel) {
      await this.channel.track(this.userMeta);
    }

    if (this.userMeta.role === 'student') {
      await supabase.from('student_scores').upsert(
        {
          room_code: this.roomCode,
          player_name: this.userMeta.name,
          gender: this.userMeta.gender,
          score: newScore,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_code,player_name' }
      );
    }
  }

  async fetchQuizzesByTopic(topic) {
    const { data, error } = await supabase
      .from('quiz_questions')
      .select('*')
      .eq('topic', topic)
      .order('created_at', { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((row) => ({
        id: row.id,
        q: row.question,
        options: row.options,
        answer: row.answer_index,
      }));
    }
    return gameConfig.quizzes[topic] || [];
  }

  async fetchAllDatabaseQuizzes() {
    const { data, error } = await supabase
      .from('quiz_questions')
      .select('*')
      .order('topic', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('Gagal memuat daftar kuis:', error);
      return [];
    }
    return data || [];
  }

  async saveQuizQuestion(quizItem) {
    const payload = {
      topic: quizItem.topic,
      question: quizItem.question,
      options: quizItem.options,
      answer_index: quizItem.answer_index,
    };

    if (quizItem.id) {
      const { error } = await supabase
        .from('quiz_questions')
        .update(payload)
        .eq('id', quizItem.id);
      return !error;
    } else {
      const { error } = await supabase.from('quiz_questions').insert(payload);
      return !error;
    }
  }

  async bulkInsertQuizQuestions(quizItems) {
    if (!quizItems || !quizItems.length) return false;
    const payload = quizItems.map((item) => ({
      topic: item.topic,
      question: item.question,
      options: item.options,
      answer_index: item.answer_index,
    }));

    const { error } = await supabase.from('quiz_questions').insert(payload);
    return !error;
  }

  async deleteQuizQuestion(id) {
    const { error } = await supabase.from('quiz_questions').delete().eq('id', id);
    return !error;
  }

  async fetchKnowledgePillars() {
    const defaults = gameConfig.buildings.knowledgeHall.defaultPillars;
    const { data, error } = await supabase
      .from('knowledge_pillars')
      .select('*')
      .order('pillar_index', { ascending: true });

    if (!error && data && data.length > 0) {
      return defaults.map((defItem) => {
        const found = data.find((row) => row.pillar_index === defItem.pillar_index);
        return found ? { ...defItem, ...found } : defItem;
      });
    }
    return defaults;
  }

  async saveKnowledgePillars(pillarsList) {
    const payload = pillarsList.map((p) => ({
      pillar_index: p.pillar_index,
      subject_name: p.subject_name,
      description: p.description,
      web_url: p.web_url,
      accent_color: p.accent_color || '#2563eb',
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('knowledge_pillars')
      .upsert(payload, { onConflict: 'pillar_index' });

    if (!error) {
      this.sendTeacherCommand('pillars_updated', { pillars: payload });
    }
    return !error;
  }
}