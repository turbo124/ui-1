// Importing the application's event bus must not mount a second React root.
import mitt from 'mitt';
export const emitter = mitt();
