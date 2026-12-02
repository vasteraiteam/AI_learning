export const quadraticChapter = {
  title: "第一章 二次函数",
  sections: [
    { unit: "二次函数的图像", title: "1.1 认识二次函数", overview: "从函数表达式出发，认识抛物线的形状，并通过代入数值找到图像上的点。" },
    { unit: "顶点与对称轴", title: "1.2 探索抛物线的性质", overview: "先读懂顶点式，再用顶点和对称轴描述图像。可以进入互动课堂跟着板书学习。" },
    { unit: "实际应用", title: "1.3 用二次函数解决问题", overview: "从小球高度问题入手，确定变量的范围，再用抛物线的顶点求最大值。" },
  ],
};

export type LessonContent = {
  objective: string;
  explanation: string;
  example: string;
  examplePrompt: string;
  question: string;
  options: readonly [string, string, string];
  correctIndex: number;
  answer: string;
  figure?: string;
};

export const quadraticLessons: Record<string, LessonContent> = {
  "分数乘法": {
    objective: "理解分数乘整数的意义，并会计算简单的分数乘法。",
    explanation: "分数乘整数，表示求几个相同分数的和。可以把分子与整数相乘，分母保持不变，最后把结果化成最简分数。",
    examplePrompt: "每人吃八分之三块蛋糕，三人一共吃多少块？",
    example: "三人一共吃三个八分之三，用八分之三乘三，等于八分之九，也就是一又八分之一块。",
    question: "二分之一乘三等于多少？",
    options: ["三分之一", "二分之三", "六分之一"],
    correctIndex: 1,
    answer: "二分之一乘三，分子一乘三，分母不变，得到二分之三。",
  },
  "二次函数的图像": {
    objective: "根据二次项系数判断抛物线的开口方向。",
    explanation: "二次函数 y = ax² + bx + c（a ≠ 0）的图像是抛物线。a > 0 时开口向上，a < 0 时开口向下。",
    examplePrompt: "判断 y = −x² + 4 的开口方向，并求它与 y 轴的交点。",
    example: "y = −x² + 4 的二次项系数是 −1，所以开口向下。把 x = 0 代入，得到它与 y 轴的交点 (0, 4)。",
    question: "y = 3x² − 2 的开口朝哪边？它与 y 轴交于哪一点？",
    options: ["向下，(0, −2)", "向上，(0, −2)", "向上，(0, 2)"],
    correctIndex: 1,
    answer: "开口向上，因为 3 > 0。令 x = 0，得到 y = −2，交点是 (0, −2)。",
  },
  "顶点与对称轴": {
    objective: "从顶点式读出顶点坐标和对称轴。",
    explanation: "在 y = a(x − h)² + k 中，x = h 时平方项为 0。顶点是 (h, k)，对称轴是 x = h。",
    examplePrompt: "找出 y = 2(x − 3)² + 1 的顶点和对称轴。",
    example: "y = 2(x − 3)² + 1 的顶点是 (3, 1)，对称轴是 x = 3。",
    question: "y = −(x + 2)² + 5 的顶点和对称轴分别是什么？",
    options: ["(2, 5)，x = 2", "(−2, −5)，x = −2", "(−2, 5)，x = −2"],
    correctIndex: 2,
    answer: "把 x + 2 看成 x − (−2)。顶点是 (−2, 5)，对称轴是 x = −2。",
  },
  "实际应用": {
    objective: "用抛物线的顶点求实际问题中的最大值。",
    explanation: "先找出题目中变量的取值范围。若抛物线开口向下，且顶点对应的 x 在范围内，顶点的 y 值就是最大值。",
    examplePrompt: "小球在 0 到 4 秒内的高度为 h = −(t − 2)² + 4（米）。求最高点的高度。",
    example: "小球在 0 到 4 秒内的高度为 h = −(t − 2)² + 4（米）。顶点对应 t = 2，在取值范围内，所以最高点是 4 米。",
    question: "若高度为 h = −(t − 3)² + 9（米），且 0 ≤ t ≤ 6，何时达到最高点？",
    options: ["第 3 秒", "第 6 秒", "第 9 秒"],
    correctIndex: 0,
    answer: "第 3 秒达到最高点。此时平方项为 0，高度是 9 米。",
  },
};

export const lessonActivities = [
  { id: "explain", label: "知识讲解" },
  { id: "example", label: "例题解析" },
  { id: "practice", label: "随堂练习" },
] as const;

export type LessonActivity = typeof lessonActivities[number]["id"];
