import dotenv
import os
from groq import Groq
import sounddevice as sd
import numpy as np
from scipy.io.wavfile import write
import json

dotenv.load_dotenv()
client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

def start_transcription(file_chosen="out.wav"):
    if file_chosen and os.path.exists(file_chosen):
        with open(file_chosen, "rb") as f:
            transcript = client.audio.transcriptions.create(
                file=(file_chosen, f),
                model="whisper-large-v3-turbo",
                language="en",
                response_format="text",
                temperature=0.0,
            )
            # Completed operation: create into json
            with open(f"../DataJSON/Data.json", "w") as DJ:
                json.dump({"transcript": transcript}, DJ)
            print("View the json data inside the DataJSON folder")

    elif not file_chosen:
        print("no file found")
    else:
        print("error")