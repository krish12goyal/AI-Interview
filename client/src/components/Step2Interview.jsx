import React, { useEffect, useRef, useState } from 'react'
import { motion } from "motion/react"
import maleVideo from "../assets/videos/male-ai.mp4"
import femaleVideo from "../assets/videos/female-ai.mp4"
import Timer from './Timer.jsx'
import { FaMicrophone, FaMicrophoneSlash } from 'react-icons/fa'
import axios from "axios"
import { ServerUrl } from '../App';
import { BsArrowRight } from 'react-icons/bs'

function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function Step2Interview({ interviewData, onFinish }) {
  const { interviewId, questions, username } = interviewData;
  const [isIntroPhase, setIsIntroPhase] = useState(true);

  const [isMicOn, setIsMicOn] = useState(true);
  const [isAIPlaying, setIsAIPlaying] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingFallback, setIsTranscribingFallback] = useState(false);
  const [micError, setMicError] = useState("");

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [feedback, setFeedback] = useState("");
  const [timeLeft, setTimeLeft] = useState(
    questions[0]?.timeLimit || 60
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voiceGender, setVoiceGender] = useState("female");
  const [subtitle, setSubtitle] = useState("");

  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const speechResolveRef = useRef(null);

  const socketRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const fallbackChunksRef = useRef([]);
  const useBatchFallbackRef = useRef(false);
  const isStartingMicRef = useRef(false);
  const isMountedRef = useRef(true);

  const isMicOnRef = useRef(isMicOn);
  const isAIPlayingRef = useRef(isAIPlaying);
  const isIntroPhaseRef = useRef(isIntroPhase);

  useEffect(() => {
    isMicOnRef.current = isMicOn;
  }, [isMicOn]);

  useEffect(() => {
    isAIPlayingRef.current = isAIPlaying;
  }, [isAIPlaying]);

  useEffect(() => {
    isIntroPhaseRef.current = isIntroPhase;
  }, [isIntroPhase]);

  const currentQuestion = questions[currentIndex];
  const videoSource = voiceGender === "male" ? maleVideo : femaleVideo;

  const stopVideo = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  };

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.onplay = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    stopVideo();
    isAIPlayingRef.current = false;
    if (isMountedRef.current) {
      setIsAIPlaying(false);
      setSubtitle("");
    }
    if (speechResolveRef.current) {
      const resolve = speechResolveRef.current;
      speechResolveRef.current = null;
      resolve();
    }
  };

  const speakWithBrowserFallback = (text) => {
    return new Promise((resolve) => {
      if (!window.speechSynthesis) {
        setTimeout(resolve, Math.min(2500, Math.max(1000, text.length * 40)));
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.02;

      utterance.onstart = () => {
        videoRef.current?.play().catch(() => {});
      };
      utterance.onend = () => {
        stopVideo();
        resolve();
      };
      utterance.onerror = () => {
        stopVideo();
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    });
  };

  const speakText = (text) => {
    stopSpeech();

    return new Promise((resolve) => {
      speechResolveRef.current = resolve;
      isAIPlayingRef.current = true;
      setIsAIPlaying(true);
      setSubtitle(text);

      const finishSpeech = () => {
        stopVideo();
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = null;
        }
        audioRef.current = null;
        isAIPlayingRef.current = false;

        if (isMountedRef.current) {
          setIsAIPlaying(false);
          setTimeout(() => {
            if (isMountedRef.current) {
              setSubtitle("");
            }
            if (speechResolveRef.current === resolve) {
              speechResolveRef.current = null;
              resolve();
            }
          }, 250);
        } else if (speechResolveRef.current === resolve) {
          speechResolveRef.current = null;
          resolve();
        }
      };

      (async () => {
        await stopMic();
        try {
          const res = await axios.post(
            ServerUrl + "/api/interview/tts",
            { text, gender: voiceGender },
            { withCredentials: true, responseType: "blob" }
          );

          if (!isMountedRef.current || speechResolveRef.current !== resolve) {
            return;
          }

          const url = URL.createObjectURL(res.data);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;

          audio.onplay = () => {
            videoRef.current?.play().catch(() => {});
          };
          audio.onended = finishSpeech;
          audio.onerror = async () => {
            await speakWithBrowserFallback(text);
            finishSpeech();
          };

          await audio.play();
        } catch {
          if (!isMountedRef.current || speechResolveRef.current !== resolve) {
            return;
          }
          await speakWithBrowserFallback(text);
          finishSpeech();
        }
      })();
    });
  };

  const stopMic = () => {
    return new Promise((resolve) => {
      setIsListening(false);
      setInterimTranscript("");

      const recorder = mediaRecorderRef.current;
      const socket = socketRef.current;
      const stream = streamRef.current;

      mediaRecorderRef.current = null;
      socketRef.current = null;
      streamRef.current = null;

      const cleanupStreamAndSocket = () => {
        if (socket) {
          try {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: "CloseStream" }));
            }
            socket.close();
          } catch {}
        }
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }
      };

      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = async () => {
          const shouldRunFallback =
            useBatchFallbackRef.current && fallbackChunksRef.current.length > 0;
          const chunks = [...fallbackChunksRef.current];
          const mimeType = recorder.mimeType || "audio/webm";
          fallbackChunksRef.current = [];
          useBatchFallbackRef.current = false;

          cleanupStreamAndSocket();

          if (shouldRunFallback) {
            try {
              setIsTranscribingFallback(true);
              const blob = new Blob(chunks, { type: mimeType });
              const formData = new FormData();
              formData.append("audio", blob, "answer.webm");

              const res = await axios.post(
                ServerUrl + "/api/interview/transcribe",
                formData,
                { withCredentials: true }
              );
              const text = res.data?.transcript?.trim();
              if (text && isMountedRef.current) {
                setAnswer((prev) => (prev ? `${prev.trim()} ${text}` : text));
              }
            } catch (err) {
              console.log("Fallback transcription failed:", err);
            } finally {
              if (isMountedRef.current) {
                setIsTranscribingFallback(false);
              }
            }
          }
          resolve();
        };
        try {
          recorder.stop();
        } catch {
          cleanupStreamAndSocket();
          resolve();
        }
      } else {
        fallbackChunksRef.current = [];
        useBatchFallbackRef.current = false;
        cleanupStreamAndSocket();
        resolve();
      }
    });
  };

  const startMic = async () => {
    if (
      isAIPlayingRef.current ||
      isStartingMicRef.current ||
      mediaRecorderRef.current?.state === "recording" ||
      !isMicOnRef.current
    ) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone is not supported in this browser. You can type your answer.");
      return;
    }

    isStartingMicRef.current = true;
    setMicError("");
    fallbackChunksRef.current = [];
    useBatchFallbackRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!isMountedRef.current || !isMicOnRef.current || isAIPlayingRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      let socket = null;
      try {
        const tokenRes = await axios.get(ServerUrl + "/api/interview/deepgram-token", {
          withCredentials: true,
        });
        const accessToken = tokenRes.data?.access_token;

        if (!accessToken) {
          throw new Error("Missing Deepgram access token");
        }

        const dgUrl =
          "wss://api.deepgram.com/v1/listen?model=nova-3&language=en&smart_format=true&punctuate=true&interim_results=true";
        socket = new WebSocket(dgUrl, ["bearer", accessToken]);
        socketRef.current = socket;

        socket.onopen = () => {
          if (!isMountedRef.current || !isMicOnRef.current || isAIPlayingRef.current) {
            socket.close();
            return;
          }
          setIsListening(true);
          if (recorder.state === "inactive") {
            recorder.start(250);
          }
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const transcript = data?.channel?.alternatives?.[0]?.transcript || "";
            if (!transcript) return;

            if (data.is_final) {
              setInterimTranscript("");
              const cleaned = transcript.trim();
              if (cleaned) {
                setAnswer((prev) => (prev ? `${prev.trim()} ${cleaned}` : cleaned));
              }
            } else {
              setInterimTranscript(transcript);
            }
          } catch {}
        };

        socket.onerror = () => {
          useBatchFallbackRef.current = true;
        };

        socket.onclose = () => {
          if (isMountedRef.current) {
            setIsListening(false);
          }
        };
      } catch {
        // If temporary JWT minting fails, record locally and transcribe on stopMic
        useBatchFallbackRef.current = true;
        setIsListening(true);
      }

      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        if (socket && socket.readyState === WebSocket.OPEN && !useBatchFallbackRef.current) {
          socket.send(event.data);
        } else {
          useBatchFallbackRef.current = true;
          fallbackChunksRef.current.push(event.data);
        }
      };

      if (useBatchFallbackRef.current && recorder.state === "inactive") {
        recorder.start(250);
      }
    } catch {
      setMicError("Microphone access denied or unavailable. You can type your answer.");
      setIsMicOn(false);
    } finally {
      isStartingMicRef.current = false;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const runStep = async () => {
      if (isIntroPhase) {
        await speakText(
          `Hi ${username}, it's great to meet you today. I hope you're feeling confident and ready.`
        );
        if (cancelled) return;

        await speakText(
          "I'll ask you a few questions. Just answer naturally, and take your time. Let's begin."
        );
        if (cancelled) return;

        setIsIntroPhase(false);
      } else if (currentQuestion) {
        await new Promise((r) => setTimeout(r, 500));
        if (cancelled) return;

        if (currentIndex === questions.length - 1) {
          await speakText("Alright, this one might be a bit more challenging.");
          if (cancelled) return;
        }

        await speakText(currentQuestion.question);
        if (cancelled) return;

        if (isMicOnRef.current) {
          startMic();
        }
      }
    };

    runStep();

    return () => {
      cancelled = true;
    };
  }, [isIntroPhase, currentIndex]);

  useEffect(() => {
    if (isIntroPhase) return;
    if (!currentQuestion) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isIntroPhase, currentIndex]);

  useEffect(() => {
    if (!isIntroPhase && currentQuestion) {
      setTimeLeft(currentQuestion.timeLimit || 60);
    }
  }, [currentIndex, isIntroPhase]);

  const toggleMic = async () => {
    if (isMicOn) {
      setIsMicOn(false);
      isMicOnRef.current = false;
      await stopMic();
    } else {
      setIsMicOn(true);
      isMicOnRef.current = true;
      if (!isAIPlayingRef.current && !isIntroPhaseRef.current) {
        startMic();
      }
    }
  };

  const submitAnswer = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    const pendingInterim = interimTranscript.trim();
    await stopMic();

    const finalAnswer = [answer.trim(), pendingInterim].filter(Boolean).join(" ");
    setAnswer(finalAnswer);

    try {
      const result = await axios.post(
        ServerUrl + "/api/interview/submit-answer",
        {
          interviewId,
          questionIndex: currentIndex,
          answer: finalAnswer,
          timeTaken: currentQuestion.timeLimit - timeLeft,
        },
        { withCredentials: true }
      );

      setFeedback(result.data.feedback);
      setIsSubmitting(false);
      speakText(result.data.feedback);
    } catch (error) {
      console.log(error);
      setIsSubmitting(false);
    }
  };

  const handleNext = async () => {
    stopSpeech();
    setAnswer("");
    setInterimTranscript("");
    setFeedback("");

    if (currentIndex + 1 >= questions.length) {
      finishInterview();
      return;
    }

    await speakText("Alright, let's move to the next question.");
    setCurrentIndex((prev) => prev + 1);
  };

  const finishInterview = async () => {
    stopSpeech();
    setIsMicOn(false);
    isMicOnRef.current = false;
    await stopMic();

    try {
      const result = await axios.post(
        ServerUrl + "/api/interview/finish",
        { interviewId },
        { withCredentials: true }
      );
      onFinish(result.data);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    if (isIntroPhase) return;
    if (!currentQuestion) return;

    if (timeLeft === 0 && !isSubmitting && !feedback) {
      submitAnswer();
    }
  }, [timeLeft]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopSpeech();
      stopMic();
    };
  }, []);

  return (
    <div className='min-h-screen bg-linear-to-br from-emerald-50 via-white to-teal-100 flex items-center justify-center p-4 sm:p-6'>
      <div className='w-full max-w-350 min-h-[80vh] bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col lg:flex-row overflow-hidden'>

        {/* video section */}
        <div className='w-full lg:w-[35%] bg-white flex flex-col items-center p-6 space-y-6 border-r border-gray-200'>
          <div className='w-full max-w-md rounded-2xl overflow-hidden shadow-xl'>
            <video className='w-full h-auto overflow-hidden'
              muted
              loop
              playsInline
              preload='auto'
              src={videoSource}
              key={videoSource}
              ref={videoRef} />
          </div>

          {/* Voice Selector */}
          <div className='flex items-center gap-2 bg-gray-100 p-1 rounded-full'>
            <button
              type="button"
              onClick={() => setVoiceGender("female")}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                voiceGender === "female"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}>
              Female AI
            </button>
            <button
              type="button"
              onClick={() => setVoiceGender("male")}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                voiceGender === "male"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}>
              Male AI
            </button>
          </div>

          {/* Subtitle Area */}
          {subtitle && (
            <div className='w-full max-w-md bg-gray-50 border border-gray-200 rounded-xl p-4 shadow-sm'>
              <p className='text-gray-700 text-sm sm:text-base font-medium text-center leading-relaxed'>
                {subtitle}
              </p>
            </div>
          )}

          {/* Timer Area */}
          <div className='w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-md p-6 space-y-5'>
            <div className='flex justify-between items-center'>
              <span className='text-sm text-gray-500'>
                Interview Status
              </span>
              <span className='text-sm font-semibold text-emerald-600'>
                {isAIPlaying
                  ? "AI Speaking"
                  : isTranscribingFallback
                  ? "Transcribing..."
                  : isListening
                  ? "Listening"
                  : isMicOn
                  ? "Ready"
                  : "Mic Muted"}
              </span>
            </div>

            <div className="h-px bg-gray-200"></div>

            <div className='flex justify-center'>
              <Timer timeLeft={timeLeft} totalTime={currentQuestion?.timeLimit} />
            </div>

            <div className="h-px bg-gray-200"></div>

            <div className='grid grid-cols-2 gap-6 text-center'>
              <div>
                <span className='block text-2xl font-bold text-emerald-600'>{currentIndex + 1}</span>
                <span className='text-xs text-gray-400'>Current Question</span>
              </div>

              <div>
                <span className='block text-2xl font-bold text-emerald-600'>{questions.length}</span>
                <span className='text-xs text-gray-400'>Total Questions</span>
              </div>
            </div>

          </div>
        </div>

        {/* Text Section */}
        <div className='flex-1 flex flex-col p-4 sm:p-6 md:p-8 relative'>
          <h2 className='text-xl sm:text-2xl font-bold text-emerald-600 mb-6'>
            AI Smart Interview
          </h2>

          {!isIntroPhase && (
            <div className='relative mb-6 bg-gray-50 p-4 sm:p-6 rounded-2xl border border-gray-200 shadow-sm'>
              <p className='text-xs sm:text-sm text-gray-400 mb-2'>
                Question {currentIndex + 1} of {questions.length}
              </p>

              <div className='text-base sm:text-lg font-semibold text-gray-800 leading-relaxed'>
                {currentQuestion?.question}
              </div>
            </div>
          )}

          <textarea
            placeholder="Speak into your mic or type your answer here..."
            onChange={(e) => setAnswer(e.target.value)}
            value={answer}
            className="flex-1 bg-gray-100 p-4 sm:p-6 rounded-2xl resize-none outline-none border border-gray-200 focus:ring-2 focus:ring-emerald-500 transition text-gray-800" />

          {interimTranscript && (
            <p className='mt-2 text-xs sm:text-sm text-emerald-700 italic px-2'>
              Listening: {interimTranscript}
            </p>
          )}

          {micError && (
            <p className='mt-2 text-xs sm:text-sm text-amber-600 px-2'>
              {micError}
            </p>
          )}

          {!feedback ? (
            <div className='flex items-center gap-4 mt-6'>
              <motion.button
                onClick={toggleMic}
                whileTap={{ scale: 0.9 }}
                className={`w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded-full text-white shadow-lg transition ${
                  isListening
                    ? "bg-emerald-600 ring-4 ring-emerald-200"
                    : "bg-black"
                }`}>
                {isMicOn ? <FaMicrophone size={20} /> : <FaMicrophoneSlash size={20} />}
              </motion.button>

              <motion.button
                onClick={submitAnswer}
                disabled={isSubmitting || isIntroPhase}
                whileTap={{ scale: 0.95 }}
                className='flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 sm:py-4 rounded-2xl shadow-lg hover:opacity-90 transition font-semibold disabled:bg-gray-500'>
                {isSubmitting ? "Submitting..." : "Submit Answer"}
              </motion.button>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className='mt-6 bg-emerald-50 border border-emerald-200 p-5 rounded-2xl shadow-sm'>
              <p className='text-emerald-700 font-medium mb-4'>{feedback}</p>

              <button
                onClick={handleNext}
                className='w-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white py-3 rounded-xl shadow-md hover:opacity-90 transition flex items-center justify-center gap-1'>
                {currentIndex + 1 >= questions.length ? "Finish Interview" : "Next Question"} <BsArrowRight size={18} />
              </button>
            </motion.div>
          )}
        </div>

      </div>
    </div>
  )
}

export default Step2Interview
