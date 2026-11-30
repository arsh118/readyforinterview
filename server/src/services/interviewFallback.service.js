const ROLE_LANGUAGE_MAP = [
  { match: /python/i, language: 'python' },
  { match: /java/i, language: 'java' },
  { match: /data/i, language: 'python' },
  { match: /devops/i, language: 'bash' },
  { match: /frontend|react|backend|full[- ]?stack/i, language: 'javascript' },
];

const ROLE_TOPICS_MAP = [
  {
    match: /frontend|react/i,
    topics: ['component design', 'state management', 'performance optimization', 'accessible UI'],
    codingPrompt:
      'Write a function that receives an array of tasks and returns an object with the count of tasks in each status.',
  },
  {
    match: /backend/i,
    topics: ['API design', 'database queries', 'error handling', 'scalability'],
    codingPrompt:
      'Write an async function that retries a failed API request up to three times with exponential backoff.',
  },
  {
    match: /full[- ]?stack/i,
    topics: ['API integration', 'data flow', 'state synchronization', 'system design'],
    codingPrompt:
      'Write a function that merges a list of users with a list of preference records by user id.',
  },
  {
    match: /data/i,
    topics: ['SQL reasoning', 'data cleaning', 'metrics design', 'trend analysis'],
    codingPrompt:
      'Write a function that calculates the moving average for an array of daily metrics.',
  },
  {
    match: /devops/i,
    topics: ['CI/CD pipelines', 'containerization', 'monitoring', 'incident response'],
    codingPrompt:
      'Write a function that scans deployment steps and returns the first failed step with its index.',
  },
  {
    match: /python/i,
    topics: ['Python data structures', 'API integration', 'testing', 'debugging'],
    codingPrompt:
      'Write a Python function that groups log entries by severity and returns the counts.',
  },
  {
    match: /java/i,
    topics: ['object-oriented design', 'collections', 'concurrency', 'testing'],
    codingPrompt:
      'Write a Java method that removes duplicate integers from a list while preserving order.',
  },
];

const KNOWN_SKILLS = [
  'react',
  'javascript',
  'typescript',
  'node',
  'express',
  'mongodb',
  'sql',
  'python',
  'java',
  'docker',
  'aws',
  'css',
  'html',
  'testing',
  'rest api',
  'graphql',
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const toTitleCase = (value = '') =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

const detectLanguage = (role = '') => {
  const match = ROLE_LANGUAGE_MAP.find((entry) => entry.match.test(role));
  return match ? match.language : 'javascript';
};

const getRoleConfig = (role = '') =>
  ROLE_TOPICS_MAP.find((entry) => entry.match.test(role)) || {
    topics: ['technical decision-making', 'debugging', 'collaboration', 'problem solving'],
    codingPrompt:
      'Write a function that returns the first non-repeating character in a string.',
  };

const extractSkills = (text = '', limit = 4) => {
  const lowerText = text.toLowerCase();
  const matchedSkills = KNOWN_SKILLS.filter((skill) => lowerText.includes(skill));

  if (matchedSkills.length > 0) {
    return matchedSkills.slice(0, limit);
  }

  const words = lowerText.match(/\b[a-z]{4,}\b/g) || [];
  const uniqueWords = [...new Set(words)].filter(
    (word) =>
      ![
        'with',
        'that',
        'this',
        'have',
        'from',
        'your',
        'about',
        'built',
        'using',
        'developer',
        'engineer',
      ].includes(word)
  );

  return uniqueWords.slice(0, limit);
};

const summarizeAnswer = (answerText = '') => {
  const normalized = answerText.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return 'your recent experience';
  }

  const firstSentence = normalized.split(/[.!?]/)[0].trim();
  return firstSentence.split(' ').slice(0, 12).join(' ');
};

const getCodeEvaluationSuggestions = (code, score, codeType) => {
  const suggestions = [];

  if (!/return\b/.test(code) && codeType !== 'explain') {
    suggestions.push('Call out the returned result or final output more explicitly.');
  }
  if (!/if\b|for\b|while\b|map\b|filter\b|reduce\b|try\b|catch\b|switch\b/.test(code)) {
    suggestions.push('Show your core logic or edge-case handling a bit more clearly.');
  }
  if (score < 70) {
    suggestions.push('Walk through your reasoning step by step so the interviewer can follow your approach.');
  }

  return suggestions[0] || 'Mention edge cases, tradeoffs, and testing considerations to strengthen the answer.';
};

export const buildFallbackQuestions = (role, resumeText, totalQuestions = 5) => {
  const remainingQuestions = Math.max(1, totalQuestions - 1);
  const roleConfig = getRoleConfig(role);
  const resumeSkills = extractSkills(resumeText);
  const resumeFocus = resumeSkills.length > 0 ? resumeSkills.join(', ') : 'your recent projects and experience';
  const language = detectLanguage(role);

  const questionPool = [
    {
      text: `I noticed experience around ${resumeFocus}. Which project best represents your strengths, and what tradeoffs did you make while building it?`,
      type: 'behavioral',
      isCodeQuestion: false,
    },
    {
      text: `When working as a ${role}, how would you apply ${roleConfig.topics[0]} and ${roleConfig.topics[1]} to keep a project maintainable as it grows?`,
      type: 'technical',
      isCodeQuestion: false,
    },
    {
      text: 'Tell me about a time you had to debug a difficult issue. How did you isolate the problem, and what did you learn from the fix?',
      type: 'behavioral',
      isCodeQuestion: false,
    },
    {
      text: `If you were joining a new team tomorrow, how would you review the current architecture and identify the biggest risks around ${roleConfig.topics[2]}?`,
      type: 'technical',
      isCodeQuestion: false,
    },
  ];

  const questions = questionPool.slice(0, Math.max(remainingQuestions - 1, 0));

  questions.push({
    text: roleConfig.codingPrompt,
    type: 'technical',
    isCodeQuestion: true,
    codeType: 'write',
    codeLanguage: language,
  });

  return questions.slice(0, remainingQuestions);
};

export const buildFallbackGreeting = (role, candidateName) => {
  const safeName = candidateName || 'there';
  return `Hi ${safeName}, I’m Natalie and I’ll be guiding your ${role} interview today. Take your time and think out loud if that helps. Let’s start with the basics — tell me about yourself.`;
};

export const buildFallbackFollowUp = (answerText, nextQuestion) => {
  const summary = summarizeAnswer(answerText);
  const transition = nextQuestion?.isCodeQuestion
    ? "Thanks, that gives me a solid picture of your background. Let's move into a coding scenario."
    : "Thanks, that helps me understand your approach. Let's move on to the next topic.";

  return `${transition} You highlighted ${summary}.`;
};

export const buildFallbackCodeEvaluation = (question, code, language, codeType = 'write') => {
  const trimmedCode = code.trim();
  const lines = trimmedCode ? trimmedCode.split('\n').filter(Boolean).length : 0;

  let score = 45;
  if (trimmedCode) score += 15;
  if (/function|=>|def |class |public |private /.test(trimmedCode)) score += 12;
  if (/return\b/.test(trimmedCode)) score += 8;
  if (/if\b|for\b|while\b|map\b|filter\b|reduce\b|try\b|catch\b|switch\b/.test(trimmedCode)) score += 8;
  if (lines >= 4) score += 5;
  if (lines >= 8) score += 5;
  if (codeType === 'explain' && /\b(complexity|loop|condition|array|object|function|returns?)\b/i.test(trimmedCode)) {
    score += 10;
  }
  if (codeType === 'fix' && /\bbug|fix|issue|change|because|should\b/i.test(trimmedCode)) {
    score += 6;
  }

  score = clamp(score, 45, 92);

  const isCorrect = score >= 70;
  const taskLabel =
    codeType === 'fix'
      ? 'bug-fixing task'
      : codeType === 'explain'
      ? 'code explanation task'
      : 'implementation task';

  return {
    isCorrect,
    score,
    feedback:
      score >= 80
        ? `This is a solid ${taskLabel}. Your ${language} response shows clear structure and a practical approach.`
        : score >= 65
        ? `This is a reasonable start for the ${taskLabel}. The main idea is visible, but the interviewer would want a bit more clarity or completeness.`
        : `This response needs more depth for the ${taskLabel}. The direction is understandable, but key details are still missing.`,
    suggestions: getCodeEvaluationSuggestions(trimmedCode, score, codeType),
  };
};

export const buildFallbackFeedback = (role, messages = [], codeSubmissions = []) => {
  const candidateMessages = messages.filter(
    (message) => message.role === 'candidate' && !String(message.content).startsWith('[Code ')
  );

  const answerWordCounts = candidateMessages.map((message) =>
    String(message.content).trim().split(/\s+/).filter(Boolean).length
  );
  const averageAnswerLength =
    answerWordCounts.length > 0
      ? answerWordCounts.reduce((sum, count) => sum + count, 0) / answerWordCounts.length
      : 0;

  const combinedAnswers = candidateMessages.map((message) => message.content).join(' ').toLowerCase();
  const mentionedSkills = extractSkills(combinedAnswers, 6).length;
  const averageCodeScore =
    codeSubmissions.length > 0
      ? codeSubmissions.reduce((sum, submission) => sum + (submission.evaluation?.score || 0), 0) /
        codeSubmissions.length
      : 62;

  const communicationScore = clamp(Math.round(60 + Math.min(averageAnswerLength, 28) * 0.8), 58, 88);
  const technicalKnowledgeScore = clamp(Math.round(58 + mentionedSkills * 4 + candidateMessages.length * 2), 55, 87);
  const problemSolvingScore = clamp(Math.round(60 + averageCodeScore * 0.2 + candidateMessages.length * 1.5), 58, 90);
  const codeQualityScore = clamp(Math.round(averageCodeScore), 55, 90);
  const confidenceScore = clamp(Math.round(62 + candidateMessages.length * 2 + (averageAnswerLength > 20 ? 6 : 0)), 58, 88);

  const overallScore = Math.round(
    (communicationScore + technicalKnowledgeScore + problemSolvingScore + codeQualityScore + confidenceScore) / 5
  );

  const strengths = [];
  if (averageAnswerLength > 20) {
    strengths.push('You gave answers with enough detail to make your thinking process easy to follow.');
  } else {
    strengths.push('You kept your responses focused and moved through the interview at a steady pace.');
  }
  if (mentionedSkills > 0) {
    strengths.push(`You connected your experience back to relevant ${toTitleCase(role)} skills instead of staying overly generic.`);
  }
  if (codeSubmissions.length > 0) {
    strengths.push('You engaged with the coding portion directly and provided a concrete solution to discuss.');
  }

  const areasOfImprovement = [
    'Add more specific examples, tradeoffs, and measurable outcomes when describing your past work.',
    'When answering technical questions, explain why you chose an approach and mention edge cases earlier.',
  ];

  if (codeQualityScore < 70) {
    areasOfImprovement.push('Strengthen the coding answers by calling out assumptions, test cases, and possible optimizations.');
  }

  return {
    overallScore,
    categoryScores: {
      communicationSkills: {
        score: communicationScore,
        comment: 'You communicated your ideas clearly, and with a bit more structure your answers would feel even sharper.',
      },
      technicalKnowledge: {
        score: technicalKnowledgeScore,
        comment: `You showed a workable understanding of core ${role} topics, especially when referencing familiar tools or projects.`,
      },
      problemSolving: {
        score: problemSolvingScore,
        comment: 'Your problem-solving approach was visible, and you would benefit from narrating tradeoffs a little earlier.',
      },
      codeQuality: {
        score: codeQualityScore,
        comment: 'Your coding response had the right intent, with room to improve completeness, edge-case handling, and polish.',
      },
      confidence: {
        score: confidenceScore,
        comment: 'You stayed engaged throughout the interview, and a touch more decisiveness would make your delivery even stronger.',
      },
    },
    strengths: strengths.slice(0, 3),
    areasOfImprovement: areasOfImprovement.slice(0, 3),
    finalAssessment: `You showed a solid foundation for a ${role} interview and kept the conversation moving well. With more specific examples and clearer explanation of tradeoffs, your performance would feel noticeably stronger in a real interview setting.`,
  };
};
