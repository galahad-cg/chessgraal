// setupTests.ts - Configuration for Testing Library + Vitest
import '@testing-library/jest-dom';

// The existing tests cover the model's voice (worker); the system voice has its own tests in speech.test.tsx.
localStorage.setItem('chessgraal-voice-engine-v1', 'model');

// The tests check the French texts: without a saved choice, the application would be in English (default language).
localStorage.setItem('chessgraal-language-v1', 'fr');

// No thinking delay before hints in the tests (it has its own tests in hintCooldown.test.ts).
import { hintDelays } from '../lib/hintCooldown';
hintDelays.seconds = [0, 0, 0, 0];

// Resets the mocks between each test
beforeEach(() => {
  vi.clearAllMocks();
});

export const cleanup = () => {
  vi.clearAllMocks();
};
