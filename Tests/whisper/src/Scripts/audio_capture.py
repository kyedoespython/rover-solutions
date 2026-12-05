import dotenv
import os
from groq import Groq
import sounddevice as sd
import numpy as np
from scipy.io.wavfile import write
import json

dotenv.load_dotenv()
client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

def capture_audio(len_of_recording=10): # default to 10 seconds of recording audio
    # 10 samples/seconds at 16000hz captured
    audio = sd.rec(int(len_of_recording * 16000), samplerate=16000, channels=1, dtype='float32')

    sd.wait()
    
    print(audio.shape, audio.dtype)
    write("../Audios/out.wav", 16000, np.int16(audio * 32767))
    print("View your audio files inside the Audios folder")