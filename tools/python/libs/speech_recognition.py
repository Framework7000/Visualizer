"""speech_recognition for CodeNext: you type what you would say."""
class UnknownValueError(Exception):
    pass


class RequestError(Exception):
    pass


WaitTimeoutError = UnknownValueError


class Microphone:
    __enter__ = lambda self: self
    __exit__ = lambda self, *a: False


class AudioFile(Microphone):
    def __init__(self, name=''):
        pass


class Recognizer:
    _gn_hide = True

    def adjust_for_ambient_noise(self, *a, **k):
        pass

    def listen(self, *a, **k):
        import sys
        return sys.modules['__main__'].__dict__.get('input', input)('Say something (type it): ')

    record = lambda self, *a, **k: 'this is practice speech'
    recognize_google = recognize_sphinx = recognize_whisper = lambda self, audio, **k: audio
