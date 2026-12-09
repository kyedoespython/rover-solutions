# Compression blueprint: shared file-shrinking actions.
#
# Voice uploads are the current consumer: audio is re-encoded to a small mono
# MP3 before it reaches storage. Keeping the FFmpeg helpers behind their own
# blueprint lets other features reuse the same compression rules instead of
# copying commands or limits.
