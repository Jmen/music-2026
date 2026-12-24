// A fast Fourier transform: turns a moment of sound, in place, into how much of each pitch it holds.
// `size` is how many samples a moment has, and must be a power of two.
export const createFourier = (size) => {
  const cosines = Float64Array.from({ length: size / 2 }, (_, index) => Math.cos((2 * Math.PI * index) / size));
  const sines = Float64Array.from({ length: size / 2 }, (_, index) => -Math.sin((2 * Math.PI * index) / size));

  return (real, imaginary) => {
    for (let index = 1, swap = 0; index < size; index += 1) {
      let bit = size >> 1;
      for (; swap & bit; bit >>= 1) swap ^= bit;
      swap ^= bit;
      if (index < swap) {
        [real[index], real[swap]] = [real[swap], real[index]];
        [imaginary[index], imaginary[swap]] = [imaginary[swap], imaginary[index]];
      }
    }
    for (let width = 2; width <= size; width <<= 1) {
      const half = width >> 1;
      const stride = size / width;
      for (let start = 0; start < size; start += width) {
        for (let step = 0; step < half; step += 1) {
          const cosine = cosines[step * stride];
          const sine = sines[step * stride];
          const low = start + step;
          const high = low + half;
          const x = real[high] * cosine - imaginary[high] * sine;
          const y = real[high] * sine + imaginary[high] * cosine;
          real[high] = real[low] - x;
          imaginary[high] = imaginary[low] - y;
          real[low] += x;
          imaginary[low] += y;
        }
      }
    }
  };
};
