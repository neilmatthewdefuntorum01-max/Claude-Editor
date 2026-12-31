"""The words the whole backend agrees on. The database checks the same ones."""
PLATFORMS = ("youtube", "facebook", "instagram", "tiktok")
RATIOS = ("9:16", "16:9", "1:1")
# What each platform's posting access takes: the longest video in seconds, and the most letters in the post text.
LIMITS = {"youtube": (43200, 4900), "facebook": (14400, 4900), "instagram": (900, 2200), "tiktok": (600, 2200)}
LANGUAGES = {
    "en": "Write in clear, natural spoken English.",
    "tl": "Write in natural, everyday spoken Tagalog, not stiff textbook Filipino. Use English only for names and for things without a common Tagalog word.",
    "taglish": "Write in natural Taglish, the way Filipinos talk every day: Tagalog sentences with common English words mixed in.",
}
