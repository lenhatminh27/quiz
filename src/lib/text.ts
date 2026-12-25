/** Chuẩn hóa để so sánh: gộp khoảng trắng, bỏ hoa/thường và dấu câu ở hai đầu. */
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?"'“”‘’()]+|[\s.,;:!?"'“”‘’()]+$/g, '');
}

/** Bỏ dấu của chữ Latin (kể cả đ). Không đụng tới dấu của chữ khác như が trong tiếng Nhật. */
export function stripAccents(s: string): string {
  return s
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

export type Grade = 'exact' | 'near' | 'wrong';

/** Khi chấm bài gõ: "5 cm" như "5cm", "X-quang" như "X quang". */
const loose = (s: string) => normalize(s).replace(/(\d)\s+(?=[\p{L}%°])/gu, '$1').replace(/(\p{L})\s*[-–]\s*(?=\p{L})/gu, '$1 ');

/** 'near' nghĩa là chỉ sai dấu. */
export function gradeText(input: string, answers: string[]): Grade {
  const got = loose(input);
  if (!got) return 'wrong';
  if (answers.some((a) => loose(a) === got)) return 'exact';
  const bare = stripAccents(got);
  return answers.some((a) => stripAccents(loose(a)) === bare) ? 'near' : 'wrong';
}
