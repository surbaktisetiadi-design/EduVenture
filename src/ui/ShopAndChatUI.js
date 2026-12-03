const ACCESSORIES = [
  { id: 'graduation_cap', name: 'Topi Wisuda', price: 120, requirement: 'Terbuka untuk semua siswa' },
  { id: 'astronaut_helmet', name: 'Helm Astronot', price: 250, requirement: 'Selesaikan misi Observatorium' },
  { id: 'champion_crown', name: 'Mahkota Juara', price: 400, requirement: 'Menangkan Kuis Live' },
];

export class ShopAndChatUI {
  constructor(network, handlers) {
    this.network = network;
    this.handlers = handlers;
    this.chatPanel = document.getElementById('class-chat-panel');
    this.chatMessages = document.getElementById('class-chat-messages');
    this.chatInput = document.getElementById('class-chat-input');
    this.shopModal = document.getElementById('accessory-shop-modal');
    this.shopList = document.getElementById('accessory-shop-list');
    this.shopStatus = document.getElementById('accessory-shop-status');

    document.getElementById('btn-toggle-chat')?.addEventListener('click', () => {
      this.chatPanel?.classList.toggle('hidden');
      this.chatInput?.focus();
    });
    document.getElementById('btn-close-chat')?.addEventListener('click', () => {
      this.chatPanel?.classList.add('hidden');
    });
    document.getElementById('btn-send-chat')?.addEventListener('click', () => this._sendChat());
    this.chatInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this._sendChat();
    });
    document.getElementById('btn-open-accessory-shop')?.addEventListener('click', () => {
      this.handlers.onOpenShop();
    });
    document.getElementById('close-accessory-shop')?.addEventListener('click', () => {
      this.shopModal?.classList.add('hidden');
    });
  }

  setShopState(state) {
    if (!this.shopList) return;
    this.shopList.replaceChildren();
    document.getElementById('shop-score').textContent = String(state.score);
    this.shopStatus.textContent = '';

    for (const accessory of ACCESSORIES) {
      const owned = state.owned.includes(accessory.id);
      const equipped = state.equipped === accessory.id;
      const unlocked = owned ||
        accessory.id === 'graduation_cap' ||
        (accessory.id === 'astronaut_helmet' && state.observatoryUnlocked) ||
        (accessory.id === 'champion_crown' && state.championUnlocked);

      const card = document.createElement('article');
      card.className = 'shop-item';
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = accessory.name;
      const description = document.createElement('p');
      description.textContent = unlocked ? `${accessory.price} poin` : accessory.requirement;
      details.append(title, description);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mini-btn btn-blue';
      button.textContent = equipped ? 'Lepas' : owned ? 'Pakai' : 'Tukar';
      button.disabled = !unlocked || (!owned && state.score < accessory.price);
      button.addEventListener('click', async () => {
        this.shopStatus.textContent = '';
        const result = await this.handlers.onAccessoryAction(accessory, owned, equipped);
        if (result?.message) this.shopStatus.textContent = result.message;
        this.setShopState(this.handlers.getShopState());
      });

      card.append(details, button);
      this.shopList.append(card);
    }

    this.shopModal?.classList.remove('hidden');
  }

  addChatMessage(message) {
    if (!this.chatMessages || !message?.message) return;
    const row = document.createElement('div');
    row.className = 'chat-message';
    const author = document.createElement('strong');
    author.textContent = message.player_name || message.name || 'Pemain';
    const text = document.createElement('span');
    text.textContent = message.message || message.text;
    row.append(author, text);
    this.chatMessages.append(row);
    while (this.chatMessages.children.length > 80) {
      this.chatMessages.firstElementChild.remove();
    }
    this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
  }

  loadChatMessages(messages) {
    this.chatMessages?.replaceChildren();
    messages.forEach((message) => this.addChatMessage(message));
  }

  async _sendChat() {
    const message = this.chatInput?.value.trim();
    if (!message) return;
    const sent = await this.network.sendClassChat(message);
    if (!sent) return;
    this.addChatMessage({
      player_name: this.network.userMeta?.name,
      message: message.slice(0, 240),
    });
    this.chatInput.value = '';
  }
}
