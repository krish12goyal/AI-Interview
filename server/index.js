import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/connectDb.js"
import cookieParser from "cookie-parser"
dotenv.config()
import cors from "cors"
import authRouter from "./routes/auth.routes.js"
import userRouter from "./routes/user.route.js"
import interviewRouter from "./routes/interview.route.js"
import paymentRouter from "./routes/payment.controller.js"


const app = express()
app.use(cors({
    origin:"https://ai-interview-1-client.onrender.com",
    credentials:true
}))

app.use(express.json())
app.use(cookieParser())

app.use("/api/auth", authRouter)
app.use("/api/user", userRouter)
app.use("/api/interview", interviewRouter)
app.use("/api/payment", paymentRouter)




const PORT = process.env.PORT || 6000
app.listen(PORT, ()=>{
    console.log(`Server running on port ${PORT}`)
    connectDB()
})
