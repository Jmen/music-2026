// Players only report their position now and then, so this fills in the moments between.
export const createClock = (player) => {
  let reported = 0;
  let at = 0;
  return () => {
    const { seconds, playing } = player;
    if (seconds !== reported || !playing) {
      reported = seconds;
      at = performance.now();
    }
    return reported + Math.min(0.3, (performance.now() - at) / 1000);
  };
};
