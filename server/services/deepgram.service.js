import axios from "axios";

const DEEPGRAM_BASE_URL = "https://api.deepgram.com/v1";

const getApiKey = () => {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) {
        throw new Error("DEEPGRAM_API_KEY is not configured.");
    }
    return apiKey;
};

/**
 * Mint a short-lived Deepgram JWT so the browser can open a live WebSocket
 * without exposing the master API key.
 */
export const createTempToken = async () => {
    const apiKey = getApiKey();

    const response = await axios.post(
        `${DEEPGRAM_BASE_URL}/auth/grant`,
        {},
        {
            headers: {
                Authorization: `Token ${apiKey}`,
                "Content-Type": "application/json",
            },
        }
    );

    return response.data;
};

/**
 * Convert text to MP3 audio using Deepgram Aura-2 voices.
 */
export const synthesizeSpeech = async (text, gender = "female") => {
    const apiKey = getApiKey();
    const model = gender === "male" ? "aura-2-orion-en" : "aura-2-thalia-en";

    const response = await axios.post(
        `${DEEPGRAM_BASE_URL}/speak`,
        { text },
        {
            params: {
                model,
                encoding: "mp3",
            },
            headers: {
                Authorization: `Token ${apiKey}`,
                "Content-Type": "application/json",
            },
            responseType: "arraybuffer",
        }
    );

    return Buffer.from(response.data);
};

/**
 * Fallback pre-recorded transcription via Deepgram Nova-3 REST API.
 */
export const transcribeAudioBuffer = async (buffer, mimetype = "audio/webm") => {
    const apiKey = getApiKey();

    const response = await axios.post(
        `${DEEPGRAM_BASE_URL}/listen`,
        buffer,
        {
            params: {
                model: "nova-3",
                language: "en",
                smart_format: true,
                punctuate: true,
            },
            headers: {
                Authorization: `Token ${apiKey}`,
                "Content-Type": mimetype,
            },
        }
    );

    return (
        response.data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || ""
    );
};
