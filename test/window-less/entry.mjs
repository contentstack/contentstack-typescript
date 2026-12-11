// Entry for the window-less regression bundle: exposes the built SDK default export as a global.
import contentstack from '../../dist/modern/index.js';

globalThis.__CS = contentstack;
