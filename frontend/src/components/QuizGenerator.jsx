import React, { useState } from "react";
import { ClipboardCheck, CheckCircle2, XCircle, Box, RefreshCw, Sparkles } from "lucide-react";
import { anatomyApi } from "../api/anatomyApi.js";

const SYSTEMS = [
  "Muscular System",
  "Skeletal System",
  "Nervous System",
  "Cardiovascular System",
  "Respiratory System",
  "Digestive System",
  "Urinary System",
  "Endocrine System",
];

export function QuizGenerator({ studentId = "demo_student", onSelectStructure, onQuizCompleted }) {
  const [bodySystem, setBodySystem] = useState("Muscular System");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("beginner");
  const [questionType, setQuestionType] = useState("mixed");
  const [numQuestions, setNumQuestions] = useState(5);

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError("");
    setEvaluation(null);
    setAnswers({});
    setLoading(true);
    try {
      const res = await anatomyApi.generateQuiz({
        body_system: bodySystem,
        topic: topic.trim() || null,
        difficulty,
        question_type: questionType,
        num_questions: Number(numQuestions),
        student_id: studentId,
      });
      setQuiz(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!quiz) return;
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        quiz_session_id: quiz.quiz_session_id,
        student_id: studentId,
        save_result: true,
        answers: quiz.questions.map((q) => ({
          question_id: q.question_id,
          user_answer: answers[q.question_id] || "",
        })),
      };
      // Ensure non-empty answer string for unanswered items
      payload.answers = payload.answers.map((a) => ({
        ...a,
        user_answer: a.user_answer.trim() ? a.user_answer : "(unanswered)",
      }));
      const res = await anatomyApi.evaluateQuiz(payload);
      setEvaluation(res);
      if (onQuizCompleted) onQuizCompleted(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <ClipboardCheck size={18} color="#0f766e" />
            AI-Powered Quiz Generator
          </h2>
          <p className="subtitle">Generate MCQ, True/False, and Identification quizzes with verified explanations</p>
        </div>
        {quiz && (
          <span className={`badge ${quiz.ai_mode === "gemini" ? "badge-blue" : "badge-teal"}`}>
            <Sparkles size={12} /> {quiz.ai_mode === "gemini" ? "Gemini JSON" : "Verified RAG Quiz"}
          </span>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <form onSubmit={handleGenerate} style={{ marginBottom: "1rem" }}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="quiz-system">Body System</label>
            <select id="quiz-system" className="select" value={bodySystem} onChange={(e) => setBodySystem(e.target.value)}>
              {SYSTEMS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="quiz-topic">Topic (Optional)</label>
            <input
              id="quiz-topic"
              className="input"
              placeholder="e.g., Biceps Brachii, Upper Limb"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="quiz-diff">Difficulty</label>
            <select id="quiz-diff" className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="quiz-type">Question Format</label>
            <select id="quiz-type" className="select" value={questionType} onChange={(e) => setQuestionType(e.target.value)}>
              <option value="mixed">Mixed</option>
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="true_false">True / False</option>
              <option value="identification">Anatomy Identification</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="quiz-count">Questions</label>
            <select
              id="quiz-count"
              className="select"
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
            >
              {[3, 5, 7, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button className="btn btn-primary" type="submit" disabled={loading}>
          <RefreshCw size={15} /> {loading ? "Generating Quiz..." : "Generate Quiz"}
        </button>
      </form>

      {quiz && !evaluation && (
        <div>
          {quiz.questions.map((q, idx) => (
            <div key={q.question_id} className="quiz-question">
              <div className="result-top" style={{ marginBottom: "0.45rem" }}>
                <span className="badge badge-blue">
                  Q{idx + 1} · {q.question_type.replace("_", " ").toUpperCase()}
                </span>
                {q.structure_id && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => onSelectStructure && onSelectStructure(q.viewer_action)}
                  >
                    <Box size={12} /> Hint in 3D
                  </button>
                )}
              </div>
              <p style={{ margin: "0.35rem 0 0.65rem", fontWeight: 600, fontSize: "0.92rem" }}>{q.question_text}</p>

              {q.question_type === "identification" ? (
                <input
                  className="input"
                  placeholder="Type the anatomical structure name (e.g., Biceps Brachii)..."
                  value={answers[q.question_id] || ""}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))}
                />
              ) : (
                q.options.map((opt) => {
                  const selected = answers[q.question_id] === opt;
                  return (
                    <label
                      key={opt}
                      className={`quiz-option ${selected ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name={q.question_id}
                        checked={selected}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.question_id]: opt }))}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })
              )}
            </div>
          ))}

          <button className="btn btn-primary" type="button" disabled={submitting} onClick={handleSubmitQuiz}>
            <CheckCircle2 size={15} /> {submitting ? "Evaluating..." : "Submit & Grade Quiz"}
          </button>
        </div>
      )}

      {evaluation && (
        <div>
          <div
            className="result-card"
            style={{
              background: evaluation.score_percentage >= 70 ? "#eaf9ef" : "#fff5e5",
              borderColor: evaluation.score_percentage >= 70 ? "#86efac" : "#fcd34d",
              marginBottom: "1rem",
            }}
          >
            <div className="result-top">
              <div>
                <h3 style={{ margin: 0 }}>
                  Score: {evaluation.correct_answers} / {evaluation.total_questions} ({evaluation.score_percentage}%)
                </h3>
                <p style={{ margin: "0.3rem 0 0", fontSize: "0.88rem" }}>{evaluation.summary_feedback}</p>
              </div>
              <span className="badge badge-teal">
                {evaluation.saved_to_progress ? "Saved to Learning Progress" : "Not Saved"}
              </span>
            </div>
          </div>

          {evaluation.results.map((r, idx) => (
            <div
              key={r.question_id}
              className={`quiz-question ${r.is_correct ? "quiz-result-correct" : "quiz-result-wrong"}`}
            >
              <div className="result-top">
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                  {r.is_correct ? <CheckCircle2 size={16} color="#15803d" /> : <XCircle size={16} color="#b91c1c" />}
                  Q{idx + 1}: {r.is_correct ? "Correct" : "Incorrect"}
                </strong>
                {r.structure_id && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => onSelectStructure && onSelectStructure(r.viewer_action)}
                  >
                    <Box size={12} /> Highlight {r.structure_id}
                  </button>
                )}
              </div>
              <p style={{ margin: "0.4rem 0", fontSize: "0.88rem", fontWeight: 600 }}>{r.question_text}</p>
              <div style={{ fontSize: "0.83rem" }}>
                <strong>Your answer:</strong> {r.user_answer}
                {!r.is_correct && (
                  <>
                    <br />
                    <strong>Correct answer:</strong> {r.correct_answer}
                  </>
                )}
              </div>
              <div style={{ fontSize: "0.82rem", marginTop: "0.35rem" }}>
                <strong>Explanation:</strong> {r.explanation}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
