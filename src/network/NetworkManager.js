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

    this.channel = supabase.channel(`eduventure-v6:${this.roomCode}`, {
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

    this.channel.on('broadcast', { event: 'class_chat' }, ({ payload }) => {
      callbacks.onClassChat?.(payload);
    });

    this.channel.on('broadcast', { event: 'quiz_answer' }, ({ payload }) => {
      callbacks.onQuizAnswer?.(payload);
    });

    await this.channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await this.channel.track(this.userMeta);
      }
    });
  }

  async _broadcast(event, payload) {
    if (!this.channel) return false;
    const status = await this.channel.send({ type: 'broadcast', event, payload });
    if (status !== 'ok') {
      console.error(`Gagal mengirim event ${event}:`, status);
      return false;
    }
    return true;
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

  async updatePlayerMeta(updates) {
    if (!this.userMeta) return;
    Object.assign(this.userMeta, updates);
    if (this.channel) {
      const status = await this.channel.track(this.userMeta);
      if (status !== 'ok') console.error('Gagal memperbarui presence pemain:', status);
    }
  }

  async saveTeamAssignments(assignments, students = []) {
    const playerNames = new Map(students.map((student) => [student.id, student.name]));
    const payload = Object.entries(assignments).map(([studentId, teamId]) => ({
      room_code: this.roomCode,
      student_id: playerNames.get(studentId) || studentId,
      team_id: teamId,
      updated_at: new Date().toISOString(),
    }));
    if (!payload.length) return true;

    const { error } = await supabase
      .from('class_team_assignments')
      .upsert(payload, { onConflict: 'room_code,student_id' });
    if (error) {
      console.error('Gagal menyimpan pembagian tim:', error);
      return false;
    }
    return true;
  }

  async fetchTeamAssignment(playerName) {
    const { data, error } = await supabase
      .from('class_team_assignments')
      .select('team_id')
      .eq('room_code', this.roomCode)
      .eq('student_id', playerName)
      .maybeSingle();
    if (error) {
      console.error('Gagal memuat tim pemain:', error);
      return null;
    }
    return data?.team_id || null;
  }

  async fetchStudentInventory(playerName) {
    const { data, error } = await supabase
      .from('student_inventory')
      .select('owned_accessories,equipped_accessory')
      .eq('room_code', this.roomCode)
      .eq('player_name', playerName)
      .maybeSingle();
    if (error) {
      console.error('Gagal memuat aksesoris pemain:', error);
      return { owned: [], equipped: null };
    }
    return {
      owned: Array.isArray(data?.owned_accessories) ? data.owned_accessories : [],
      equipped: data?.equipped_accessory || null,
    };
  }

  async saveStudentInventory(playerName, owned, equipped) {
    const { error } = await supabase.from('student_inventory').upsert(
      {
        room_code: this.roomCode,
        player_name: playerName,
        owned_accessories: owned,
        equipped_accessory: equipped,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'room_code,player_name' }
    );
    if (error) {
      console.error('Gagal menyimpan aksesoris pemain:', error);
      return false;
    }
    return true;
  }

  async fetchRecentClassChat() {
    const { data, error } = await supabase
      .from('class_chat_messages')
      .select('player_id,player_name,player_role,message,created_at')
      .eq('room_code', this.roomCode)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      console.error('Gagal memuat obrolan kelas:', error);
      return [];
    }
    return (data || []).reverse();
  }

  async sendClassChat(message) {
    const text = message.trim().slice(0, 240);
    if (!text || !this.channel || !this.userMeta) return false;

    const payload = {
      room_code: this.roomCode,
      player_id: this.localId,
      player_name: this.userMeta.name,
      player_role: this.userMeta.role,
      message: text,
    };
    const { data, error } = await supabase
      .from('class_chat_messages')
      .insert(payload)
      .select('created_at')
      .single();
    if (error) {
      console.error('Gagal menyimpan pesan obrolan:', error);
      return false;
    }

    await this._broadcast('class_chat', { ...payload, created_at: data.created_at });
    return true;
  }

  async createQuizSession(topic) {
    const { data, error } = await supabase
      .from('quiz_sessions')
      .insert({
        room_code: this.roomCode,
        topic,
        started_by: this.userMeta?.name || 'Guru',
      })
      .select('id')
      .single();
    if (error) {
      console.error('Gagal membuat riwayat sesi kuis:', error);
      return null;
    }
    return data.id;
  }

  async recordQuizAnswer(answer) {
    if (!answer.sessionId || !this.userMeta) return false;
    const row = {
      session_id: answer.sessionId,
      question_index: answer.questionIndex,
      question_text: answer.questionText,
      student_id: this.localId,
      player_name: this.userMeta.name,
      team_id: this.userMeta.teamId || null,
      answer_index: answer.answerIndex,
      is_correct: answer.isCorrect,
      points_awarded: answer.isCorrect ? 100 : 0,
    };
    const { error } = await supabase
      .from('quiz_session_answers')
      .upsert(row, { onConflict: 'session_id,student_id,question_index' });
    if (error) {
      console.error('Gagal menyimpan jawaban kuis:', error);
      return false;
    }
    return true;
  }

  async finishQuizSession(sessionId) {
    if (!sessionId) return false;
    const { error } = await supabase
      .from('quiz_sessions')
      .update({ status: 'completed', ended_at: new Date().toISOString() })
      .eq('id', sessionId)
      .eq('room_code', this.roomCode);
    if (error) {
      console.error('Gagal menyimpan akhir sesi kuis:', error);
      return false;
    }
    return true;
  }

  async fetchQuizAnalytics(sessionId) {
    if (!sessionId) return null;
    const [{ data: session, error: sessionError }, { data: answers, error: answersError }] =
      await Promise.all([
        supabase.from('quiz_sessions').select('*').eq('id', sessionId).maybeSingle(),
        supabase
          .from('quiz_session_answers')
          .select('question_index,question_text,is_correct,student_id,player_name,team_id,points_awarded')
          .eq('session_id', sessionId),
      ]);
    if (sessionError || answersError) {
      console.error('Gagal memuat analisis kuis:', sessionError || answersError);
      return null;
    }

    const byQuestion = new Map();
    const byStudent = new Map();
    const teamScores = { red: 0, blue: 0, green: 0, yellow: 0 };
    for (const answer of answers || []) {
      const item = byQuestion.get(answer.question_index) || {
        questionIndex: answer.question_index,
        questionText: answer.question_text,
        total: 0,
        incorrect: 0,
      };
      item.total += 1;
      if (!answer.is_correct) item.incorrect += 1;
      byQuestion.set(answer.question_index, item);

      const student = byStudent.get(answer.student_id) || {
        id: answer.student_id,
        name: answer.player_name,
        score: 0,
      };
      student.score += answer.points_awarded || 0;
      byStudent.set(answer.student_id, student);
      if (Object.hasOwn(teamScores, answer.team_id)) {
        teamScores[answer.team_id] += answer.points_awarded || 0;
      }
    }
    return {
      session,
      students: [...byStudent.values()].sort((a, b) => b.score - a.score),
      teamScores,
      questions: [...byQuestion.values()].sort(
        (a, b) => b.incorrect - a.incorrect || a.questionIndex - b.questionIndex
      ),
    };
  }

  async fetchRecentQuizSessions() {
    const { data, error } = await supabase
      .from('quiz_sessions')
      .select('id,topic,status,started_at,ended_at')
      .eq('room_code', this.roomCode)
      .order('started_at', { ascending: false })
      .limit(20);
    if (error) {
      console.error('Gagal memuat riwayat sesi kuis:', error);
      return [];
    }
    return data || [];
  }

  async saveActivePresentation(title, sourceUrl) {
    const { error } = await supabase.from('class_presentations').upsert(
      {
        room_code: this.roomCode,
        title,
        source_url: sourceUrl,
        started_at: new Date().toISOString(),
        updated_by: this.localId,
      },
      { onConflict: 'room_code' }
    );
    if (error) {
      console.error('Gagal menyimpan presentasi aktif:', error);
      return false;
    }
    return true;
  }

  async fetchActivePresentation() {
    const { data, error } = await supabase
      .from('class_presentations')
      .select('title,source_url,started_at')
      .eq('room_code', this.roomCode)
      .maybeSingle();
    if (error) {
      console.error('Gagal memuat presentasi aktif:', error);
      return null;
    }
    return data || null;
  }

  async clearActivePresentation() {
    const { error } = await supabase
      .from('class_presentations')
      .delete()
      .eq('room_code', this.roomCode);
    if (error) {
      console.error('Gagal menutup presentasi kelas:', error);
      return false;
    }
    return true;
  }

  sendQuizAnswerEvent(payload) {
    return this._broadcast('quiz_answer', payload);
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