export function apportion(weights: readonly number[], total: number): number[] {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError(`Total must be a non-negative safe integer: ${total}`);
  }

  let weightSum = 0n;
  for (const weight of weights) {
    if (!Number.isSafeInteger(weight) || weight < 0) {
      throw new RangeError(`Weight must be a non-negative safe integer: ${weight}`);
    }
    weightSum += BigInt(weight);
  }

  if (weights.length === 0) {
    return [];
  }

  if (weightSum === 0n) {
    return weights.map(() => 0);
  }

  const totalBig = BigInt(total);
  const shares: number[] = [];
  const remainders: { index: number; remainder: bigint }[] = [];
  let allocated = 0;

  for (let i = 0; i < weights.length; i++) {
    const weight = weights[i]!;
    const numerator = BigInt(weight) * totalBig;
    const floor = Number(numerator / weightSum);
    const remainder = numerator % weightSum;
    shares.push(floor);
    remainders.push({ index: i, remainder });
    allocated += floor;
  }

  remainders.sort((a, b) => {
    if (a.remainder > b.remainder) {
      return -1;
    }
    if (a.remainder < b.remainder) {
      return 1;
    }
    return a.index - b.index;
  });

  const leftover = total - allocated;
  for (let i = 0; i < leftover; i++) {
    const target = remainders[i];
    if (target) {
      shares[target.index] = (shares[target.index] ?? 0) + 1;
    }
  }

  return shares;
}
