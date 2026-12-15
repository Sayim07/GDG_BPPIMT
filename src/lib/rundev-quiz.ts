import { RelayConfig, RelayQuizQuestion } from "@/lib/admin-types";
import { RunDevQuizQuestionPublic } from "@/lib/rundev-types";

interface QuizQuestionInternal extends RunDevQuizQuestionPublic {
  correctIndex: number;
}

const GCP_GAUNTLET_QUESTIONS: QuizQuestionInternal[] = [
  {
    id: "q1",
    topic: "Google Cloud",
    question: "Which Google Cloud service lets you run stateless containers on a fully managed serverless platform with automatic scaling to zero?",
    options: ["Cloud Run", "Compute Engine", "Cloud Spanner", "Cloud Armor"],
    correctIndex: 0,
  },
  {
    id: "q2",
    topic: "Web & HTTP",
    question: "Which HTTP status code range indicates that a request was successfully received, understood, and accepted?",
    options: ["1xx", "2xx", "4xx", "5xx"],
    correctIndex: 1,
  },
  {
    id: "q3",
    topic: "Gemini AI",
    question: "What does a temperature value closer to 0.0 do in a Gemini text generation request?",
    options: [
      "Increases output randomness and creativity",
      "Makes responses more deterministic and focused",
      "Doubles the context window length",
      "Bypasses token rate limits",
    ],
    correctIndex: 1,
  },
  {
    id: "q4",
    topic: "Firebase",
    question: "Which Firebase product provides real-time NoSQL document synchronization across connected web and mobile clients?",
    options: ["Firebase Hosting", "Cloud Firestore", "Firebase App Check", "Cloud Functions"],
    correctIndex: 1,
  },
  {
    id: "q5",
    topic: "Next.js",
    question: "In Next.js App Router, which directive marks a component so it can use React hooks like useState and useEffect?",
    options: ['"use server"', '"use strict"', '"use client"', '"use browser"'],
    correctIndex: 2,
  },
  {
    id: "q6",
    topic: "CS Core",
    question: "What is the average time complexity of looking up a key in a well-distributed Hash Map?",
    options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
    correctIndex: 0,
  },
  {
    id: "q7",
    topic: "Security",
    question: "Why should database connection strings and API secret keys never be prefixed with NEXT_PUBLIC_ in Next.js?",
    options: [
      "Next.js fails to compile files using NEXT_PUBLIC_",
      "NEXT_PUBLIC_ variables are bundled into client-side JavaScript and exposed publicly",
      "They are automatically encrypted with a random salt",
      "They only work in CSS files",
    ],
    correctIndex: 1,
  },
  {
    id: "q8",
    topic: "DNS & Deploy",
    question: "Which DNS record type maps a subdomain like gdg.bppimt.ac.in to another domain hostname?",
    options: ["MX", "CNAME", "PTR", "SRV"],
    correctIndex: 1,
  },
  {
    id: "q9",
    topic: "APIs",
    question: "Which HTTP method is idempotent and typically used to check if a URL is reachable without downloading its full response body?",
    options: ["POST", "CONNECT", "HEAD", "TRACE"],
    correctIndex: 2,
  },
  {
    id: "q10",
    topic: "Git",
    question: "Which Git command fetches remote commits and integrates them into your current branch in one step?",
    options: ["git clone", "git pull", "git stash", "git tag"],
    correctIndex: 1,
  },
];

export function getPublicQuizQuestions(
  customQuestions?: RelayQuizQuestion[]
): RunDevQuizQuestionPublic[] {
  const source =
    customQuestions && customQuestions.length > 0
      ? customQuestions
      : GCP_GAUNTLET_QUESTIONS;
  return source.map(({ correctIndex: _c, ...rest }) => rest);
}

export function gradeQuizAnswers(
  answers: Record<string, number>,
  customQuestions?: RelayQuizQuestion[],
  passScore?: number
): {
  score: number;
  total: number;
  passed: boolean;
} {
  const source =
    customQuestions && customQuestions.length > 0
      ? customQuestions
      : GCP_GAUNTLET_QUESTIONS;
  let score = 0;
  for (const q of source) {
    if (answers[q.id] === q.correctIndex) {
      score += 1;
    }
  }
  const required =
    typeof passScore === "number" && passScore > 0
      ? Math.min(passScore, source.length)
      : Math.min(8, source.length);
  return {
    score,
    total: source.length,
    passed: score >= required,
  };
}

export const ROUND_DURATION_MINUTES: Record<1 | 2 | 3 | 4, number> = {
  1: 20,
  2: 20,
  3: 10,
  4: 10,
};

export const DEFAULT_RELAY_CONFIG: RelayConfig = {
  durationMinutes: 60,
  round1: {
    title: "Material Sketch (UI/UX Wireframe)",
    brief: "Design your 2-screen wireframe in any tool (Figma, Canva, Adobe XD, Penpot, Miro, Photoshop cloud link...) and paste the share link to unlock Round 2.",
    hint: "Any valid https:// design-tool link is accepted.",
    durationMinutes: 20,
  },
  round2: {
    title: "Gemini Forge (Vibecoding)",
    brief: "Build the functional frontend + mock API prototype on this laptop from Round 1's wireframe.",
    hint: "Teammates verify functionality before moving to deployment.",
    durationMinutes: 20,
  },
  round3: {
    title: "Cloud Run (Deploy & Ship)",
    brief: "Deploy your prototype live (Vercel, Netlify, Cloudflare Pages, Firebase Hosting, GitHub Pages, Cloud Run...) and submit the live HTTPS URL.",
    hint: "System automatically verifies HTTP 2xx/3xx reachability on any host.",
    durationMinutes: 10,
  },
  round4: {
    title: "GCP Gauntlet (Final Tech Quiz)",
    brief: "Score at least 8/10 to stop your official relay clock. Scoring below 8/10 triggers a 20-second screen lock.",
    hint: "10 technical questions on Google Cloud, Web, Gemini AI, Firebase, Next.js & Git.",
    passScore: 8,
    lockSeconds: 20,
    durationMinutes: 10,
    questions: GCP_GAUNTLET_QUESTIONS.map((q) => ({
      id: q.id,
      topic: q.topic,
      question: q.question,
      options: [
        q.options[0] || "",
        q.options[1] || "",
        q.options[2] || "",
        q.options[3] || "",
      ],
      correctIndex: q.correctIndex,
    })),
  },
};
