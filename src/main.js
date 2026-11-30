import { Game } from './core/Game.js';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  const loadingScreen = document.getElementById('loading-screen');

  try {
    const context =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');

    if (!context) {
      throw new Error('WebGL is not available');
    }

    const game = new Game(canvas);
    game.start();

    setTimeout(() => {
      loadingScreen.style.opacity = '0';
      setTimeout(() => loadingScreen.classList.add('hidden'), 500);
    }, 800);
  } catch (error) {
    console.error(error);
    loadingScreen.classList.add('hidden');

    const lobbyError = document.getElementById('lobby-error');
    lobbyError.textContent =
      'Dunia 3D tidak dapat dimulai. Aktifkan WebGL atau hardware acceleration pada browser, lalu muat ulang halaman.';
    lobbyError.classList.remove('hidden');

    const joinButton = document.getElementById('btn-join-world');
    joinButton.disabled = true;
  }
});
