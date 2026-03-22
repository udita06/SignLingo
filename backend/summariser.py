import os, asyncio, time

SUMMARY_WORD_TRIGGER = int(os.getenv("SUMMARY_WORD_TRIGGER", 10))

def _rule_based_summary(text: str) -> str:
    """Group every 8-10 words into sentences; return last 3."""
    words     = text.split()
    chunk_sz  = 9
    sentences = [
        " ".join(words[i:i+chunk_sz])
        for i in range(0, len(words), chunk_sz)
        if words[i:i+chunk_sz]
    ]
    return " ".join(sentences[-3:]) if sentences else text

async def summarise(text: str, timeout_s: float = 2.5) -> tuple[str, str]:
    """
    Returns (summary_text, source) where source is 'openai' or 'rule_based'.
    OpenAI call is cancelled after timeout_s and falls back to rule-based.
    """
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        return _rule_based_summary(text), "rule_based"

    try:
        import openai
        client = openai.AsyncOpenAI(api_key=api_key)

        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-3.5-turbo",
                max_tokens=150,
                messages=[
                    {"role": "system",
                     "content": "Summarise the following ASL transcript into 2-3 readable sentences."},
                    {"role": "user", "content": text},
                ]
            ),
            timeout=timeout_s,
        )
        return response.choices[0].message.content.strip(), "openai"

    except Exception:
        return _rule_based_summary(text), "rule_based"
