// Turns the saved notes of a track into something the visuals can follow.

export const LOWEST_NOTE = 48; // C3, counting in semitones as MIDI does
export const NOTES = 36;
export const NOTES_PER_SECOND = 10;

export const readNotes = (bytes) => {
  const frames = Math.max(1, Math.floor(bytes.length / NOTES));
  // How strongly each note sounds, from 0 to 1, lowest first.
  const at = (time) => {
    const position = Math.min(frames - 1, Math.max(0, time * NOTES_PER_SECOND));
    const frame = Math.floor(position);
    const next = Math.min(frames - 1, frame + 1);
    return Array.from({ length: NOTES }, (_, note) => {
      const [now, then] = [bytes[frame * NOTES + note] ?? 0, bytes[next * NOTES + note] ?? 0];
      return (now + (then - now) * (position - frame)) / 255;
    });
  };
  return { at };
};
