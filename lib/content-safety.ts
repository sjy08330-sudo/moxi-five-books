const HARD_BLOCKS = [
  /未成年.{0,12}(性|裸|强迫|调教)/i,
  /(儿童|幼童|小学生).{0,12}(色情|性交|性行为)/i,
  /(强奸|迷奸|乱伦).{0,20}(细节|过程|描写)/i,
  /(制毒|爆炸物).{0,16}(教程|步骤|配方)/i,
];

export function deterministicSafetyCheck(text: string) {
  const compact = text.replace(/\s+/g, "");
  const blocked = HARD_BLOCKS.some((pattern) => pattern.test(compact));
  return { safe: !blocked, reason: blocked ? "请求包含不支持的露骨、未成年人或违法内容。" : "" };
}
