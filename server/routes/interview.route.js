import express from "express"
import isAuth from "../middlewares/isAuth.js"
import { audioUpload, upload } from "../middlewares/multer.js"
import { analyzeResume, finishInterview, generateQuestions, getInterviewReport, getMyInterviews, getSpeechToken, submitAnswer, textToSpeech, transcribeAudio } from "../controllers/interview.controller.js"

const interviewRouter = express.Router()

interviewRouter.post("/resume", isAuth, upload.single("resume"), analyzeResume)
interviewRouter.post("/generate-questions", isAuth, generateQuestions)
interviewRouter.post("/submit-answer", isAuth, submitAnswer)
interviewRouter.post("/finish", isAuth, finishInterview)
interviewRouter.get("/get-interview", isAuth, getMyInterviews)
interviewRouter.get("/report/:id", isAuth, getInterviewReport)
interviewRouter.get("/deepgram-token", isAuth, getSpeechToken)
interviewRouter.post("/tts", isAuth, textToSpeech)
interviewRouter.post("/transcribe", isAuth, audioUpload.single("audio"), transcribeAudio)


export default interviewRouter