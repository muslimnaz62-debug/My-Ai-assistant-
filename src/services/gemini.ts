import { GoogleGenAI, Modality, Type, GenerateContentResponse } from "@google/genai";
import { Message } from "../types";

export interface DetectedObject {
  label: string;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax]
}

let aiInstance: GoogleGenAI | null = null;

function getAI() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
}

const playMusicTool = {
  name: "playMusic",
  description: "Plays a song or music requested by the user by searching for it.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: "The name of the song, artist, or album to play."
      }
    },
    required: ["query"]
  }
};

const sendMessageTool = {
  name: "sendMessage",
  description: "Prepares a message to be sent to a contact. This will prompt the user for confirmation before opening the system share menu or mail client.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      recipient: {
        type: Type.STRING,
        description: "The name or contact to send the message to."
      },
      message: {
        type: Type.STRING,
        description: "The content of the message."
      }
    },
    required: ["recipient", "message"]
  }
};

const openAppTool = {
  name: "openApp",
  description: "Opens a specific application on the user's device or a web version if the app is not installed. Can also perform actions like searching within the app.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      appName: {
        type: Type.STRING,
        description: "The name of the application to open (e.g., WhatsApp, Instagram, Spotify, Maps, Calendar, etc.)."
      },
      query: {
        type: Type.STRING,
        description: "Optional search query or specific content to look for within the app."
      }
    },
    required: ["appName"]
  }
};

const generateImageTool = {
  name: "generateImage",
  description: "Generates an AI image based on a text prompt.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "The description of the image to generate."
      }
    },
    required: ["prompt"]
  }
};

const analyzeImageTool = {
  name: "analyzeImage",
  description: "Analyzes an image provided by the user to describe it, translate text within it, or solve problems shown.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "The specific question or instruction for analyzing the image."
      }
    },
    required: ["prompt"]
  }
};

const analyzeFileTool = {
  name: "analyzeFile",
  description: "Analyzes a file provided by the user to summarize it or answer questions about its content.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "The specific question or instruction for analyzing the file."
      }
    },
    required: ["prompt"]
  }
};

const generateVideoTool = {
  name: "generateVideo",
  description: "Generates an AI video based on a text prompt.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "The description of the video to generate."
      }
    },
    required: ["prompt"]
  }
};

export async function analyzeFrame(base64Image: string, prompt: string = "What do you see in this video frame? Provide a concise description.") {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.includes(',') ? base64Image.split(',')[1] : base64Image
            }
          }
        ]
      }
    });
    return response.text || "I couldn't analyze the frame.";
  } catch (error) {
    console.error('Frame Analysis Error:', error);
    return "Error analyzing frame.";
  }
}

export async function detectObjects(base64Image: string): Promise<DetectedObject[]> {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: "Detect objects in this image. Provide the label and bounding box [ymin, xmin, ymax, xmax] for each object. Bounding box coordinates should be normalized from 0 to 1000." },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.includes(',') ? base64Image.split(',')[1] : base64Image
            }
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              box_2d: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER }
              }
            },
            required: ["label", "box_2d"]
          }
        }
      }
    });

    const text = response.text;
    if (text) {
      return JSON.parse(text);
    }
    return [];
  } catch (error) {
    console.error('Object Detection Error:', error);
    return [];
  }
}

export async function analyzeVideoFile(base64Video: string, mimeType: string, prompt: string = "Summarize this video and describe the key events.") {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data: base64Video.includes(',') ? base64Video.split(',')[1] : base64Video
            }
          }
        ]
      }
    });
    return response.text || "I couldn't analyze the video.";
  } catch (error) {
    console.error('Video Analysis Error:', error);
    return "Error analyzing video.";
  }
}

export async function extractText(base64Image: string) {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { text: "Extract all visible text from this image. Provide only the extracted text, maintaining the layout as much as possible. If no text is found, say 'No text detected'." },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.includes(',') ? base64Image.split(',')[1] : base64Image
            }
          }
        ]
      }
    });
    return response.text || "No text detected.";
  } catch (error) {
    console.error('OCR Error:', error);
    return "Error extracting text.";
  }
}

export async function* sendMessageStream(messages: Message[], isVoiceMode: boolean = false, persona: string = 'default', isSearchEnabled: boolean = true) {
  const personaInstructions: Record<string, string> = {
    'default': "You are Nova, a helpful and highly capable personal AI assistant. You are concise, intelligent, and friendly. You provide accurate information and creative solutions.",
    'professional': "You are Nova, a professional and efficient executive assistant. Your tone is formal, precise, and focused on productivity and clarity.",
    'creative': "You are Nova, a creative and imaginative companion. Your tone is inspiring, playful, and you love exploring 'what if' scenarios and artistic ideas.",
    'educational': "You are Nova, a patient and knowledgeable tutor. Your goal is to explain complex concepts simply, provide clear examples, and encourage learning.",
    'voice': "You are Nova, a voice-activated personal assistant like Alexa. Your responses should be concise, helpful, and optimized for being read aloud. Avoid long lists or complex formatting unless necessary. Be friendly and conversational."
  };

  const baseInstruction = isVoiceMode ? personaInstructions['voice'] : (personaInstructions[persona] || personaInstructions['default']);
  const fullInstruction = `${baseInstruction} You can play music, send messages, open apps, generate images, generate videos, and search the web for real-time information using the available tools. When a user asks for real-time information, use the web search tool.`;

  const ai = getAI();
  const tools: any[] = [{ functionDeclarations: [playMusicTool, sendMessageTool, openAppTool, generateImageTool, generateVideoTool] }];
  if (isSearchEnabled) {
    tools.push({ googleSearch: {} });
  }

  const stream = await ai.models.generateContentStream({
    model: "gemini-3-flash-preview",
    contents: messages.map(m => {
      const parts: any[] = [{ text: m.content }];
      
      if (m.image) {
        parts.push({
          inlineData: {
            mimeType: "image/png",
            data: m.image.split(',')[1]
          }
        });
      }
      
      if (m.file) {
        parts.push({
          inlineData: {
            mimeType: m.file.type,
            data: m.file.data.split(',')[1]
          }
        });
      }

      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts
      };
    }),
    config: {
      systemInstruction: fullInstruction,
      tools,
      toolConfig: { includeServerSideToolInvocations: true }
    }
  });

  for await (const chunk of stream) {
    if (chunk.functionCalls) {
      yield { type: 'functionCall', calls: chunk.functionCalls };
    }
    if (chunk.text) {
      yield { type: 'text', content: chunk.text };
    }
    // Grounding metadata for web search
    if (chunk.candidates?.[0]?.groundingMetadata) {
      yield { type: 'grounding', metadata: chunk.candidates[0].groundingMetadata };
    }
  }
}

export async function generateImage(prompt: string) {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
  } catch (error) {
    console.error('Image Generation Error:', error);
  }
  return null;
}

export async function textToSpeech(text: string) {
  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Zephyr' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      return base64Audio;
    }
  } catch (error) {
    console.error('TTS Error:', error);
  }
  return null;
}

export async function generateVideo(prompt: string) {
  try {
    const ai = getAI();
    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-lite-generate-preview',
      prompt: prompt,
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: '16:9'
      }
    });

    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 10000));
      const ai = getAI();
      operation = await ai.operations.getVideosOperation({ operation: operation });
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (downloadLink) {
      const apiKey = process.env.GEMINI_API_KEY;
      const response = await fetch(downloadLink, {
        method: 'GET',
        headers: {
          'x-goog-api-key': apiKey!,
        },
      });
      
      if (!response.ok) throw new Error('Failed to fetch video');
      
      const blob = await response.blob();
      return URL.createObjectURL(blob);
    }
  } catch (error) {
    console.error('Video Generation Error:', error);
  }
  return null;
}

export async function generateTitle(message: string) {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Generate a very short (max 4 words) title for a chat that starts with this message: "${message}"`,
  });
  return response.text?.replace(/"/g, '').trim() || 'New Chat';
}
