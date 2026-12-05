Whisper voice to text pipeline:
(
-> Record and Capture Audio at 16000hz + user chooses listening length in seconds(int)
-> transcribe via whisper (external api)
-> convert into .mp3 file/ .wav file for listenability for user playback
-> Json File of transcription made for external api (ai chatbot / model made for purpose selected by user)
-> Markdown file created using an external api, name of the markdown matches topic(named a noun/object from summary)_(extracted from json data)
):