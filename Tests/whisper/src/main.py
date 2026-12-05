import dotenv
import os
from groq import Groq
import sounddevice as sd
import numpy as np
from scipy.io.wavfile import write
import json

dotenv.load_dotenv()
client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

def user_option():
    from Scripts.transcribe import start_transcription
    from Scripts.audio_capture import capture_audio

    audio_choose = str(input("Do you want to choose a file to use or speak (file/speak)? "))

    if audio_choose == "file":
        file_chosen = str(input("copy and paste the path to your audio file "))
        start_transcription(file_chosen=file_chosen)

    elif audio_choose == "speak":
        len_of_recording = int(input("enter seconds of recording space to use "))
        capture_audio(len_of_recording)
        start_transcription(file_chosen="out.wav")

user_option()