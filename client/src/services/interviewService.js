import API from './api.js';

const uploadResume = async (file) => {
  const formData = new FormData();
  formData.append('resume', file);

  const response = await API.post('/resume/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.data;
};

const getResume = async () => {
  const response = await API.get('/resume');
  return response.data.data;
};

const startInterview = async (role, resumeText, totalQuestions) => {
  const response = await API.post('/interview/start', {
    role,
    resumeText,
    totalQuestions,
  });
  return response.data.data;
};

const getInterview = async (interviewId) => {
  const response = await API.get(`/interview/${interviewId}`);
  return response.data.data;
};

const generateInterviewAudio = async (interviewId, text) => {
  const response = await API.post(
    `/interview/${interviewId}/speak`,
    { text },
    { timeout: 55000 }
  );
  return response.data.data.audio;
};

const submitTextAnswer = async (interviewId, answerText) => {
  const response = await API.post(`/interview/${interviewId}/answer`, {
    answer: answerText,
  });
  return response.data.data;
};

const transcribeAudio = async (audioBlob) => {
  const formData = new FormData();
  formData.append('audio', audioBlob);

  const response = await API.post('/interview/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.data;
};

const submitCode = async (interviewId, code, language) => {
  const response = await API.post(`/interview/${interviewId}/code`, {
    code,
    language,
  });
  return response.data.data;
};

const endInterview = async (interviewId) => {
  const response = await API.post(`/interview/${interviewId}/end`);
  return response.data.data;
};

export {
  uploadResume,
  getResume,
  startInterview,
  getInterview,
  generateInterviewAudio,
  submitTextAnswer,
  transcribeAudio,
  submitCode,
  endInterview,
};
