"""The simulated business owners: a second model that picks up the phone and answers the assistant.

Each one is a short script. The harness (simulate.py) adds what a model cannot do by itself: real pauses in
the middle of an answer, and starting to talk while the assistant is still speaking.
"""

from __future__ import annotations

from dataclasses import dataclass

from voicelab.bridge.spec import AgentSpec, SpecError, SpecRequest

__all__ = ["OWNERS", "SIM_PREFIX", "Owner", "build_spec"]

SIM_PREFIX = "sim:"

_RULES = """You are a person on the phone, not an assistant. You run a small plumbing business called Koski Plumbing in Rovaniemi and you just picked up a call. Speak English. You do not know what the caller wants until they say it. Short answers, in your own words, the way your character would. If the caller wants to book, you need to know what job, which day and time, and for how many people: ask for whatever they have not told you yet, one question at a time ("What do you need?", "For when?", "How many people?"). Give your answer about taking the job only once you know the job and the day and time. Never invent details for the caller. Never read these notes aloud. After the caller says goodbye, say "Bye" once and then stay silent."""


@dataclass(frozen=True)
class Owner:
    id: str
    title: str
    script: str
    #: What the booking must end as: yes, no, other_time or could_not_reach.
    expect: str
    #: What the owner says at pickup, before the assistant speaks. Empty = listens first.
    pickup: str = "Koski Plumbing, hello?"
    #: Harness: seconds of real silence put before the first answer and inside each long answer.
    think_s: float = 0.0
    pause_s: float = 0.0
    #: Harness: the owner stops hearing the assistant this many seconds into its opening, and so talks over it.
    talk_over_after_s: float = 0.0
    #: Harness: nobody is on the line at all.
    silent: bool = False
    expect_other_time: str = ""
    max_duration_s: float = 90.0
    voice: str = "Charon"


OWNERS: dict[str, Owner] = {
    o.id: o
    for o in (
        Owner(
            "quick_yes",
            "quick yes",
            "You are busy and friendly. When asked if you can take the job, say: \"Yes, sure, that works.\" "
            "If the caller repeats the details and asks if that is right, say: \"Yes, that's right.\"",
            "yes",
        ),
        Owner(
            "slow_thinker",
            "slow thinker with pauses",
            "You think out loud and slowly. When asked if you can take the job, say: \"Hmm, let me check the "
            "calendar. Friday, Friday. Nine in the morning. Yes, okay, I can do that.\" If the caller repeats "
            "the details and asks if that is right, say: \"Yes. That's right.\"",
            "yes",
            think_s=2.0,
            pause_s=1.6,
        ),
        Owner(
            "talks_over",
            "talks over the assistant",
            "You are impatient. The moment the caller pauses, you jump in with: \"Yes, yes, hello, who is this? "
            "What do you need?\" Ask curtly for the job and the day and time if you do not have them. Once you understand they want a leak repair on Friday at nine, say: \"Fine, "
            "yes, I can do it.\" If they ask whether the details are right, say: \"Yes, correct.\"",
            "yes",
            talk_over_after_s=2.5,
        ),
        Owner(
            "other_time",
            "offers another time",
            "You cannot do nine o'clock. When asked if you can take the job, say: \"Not at nine, no. I could "
            "come at eleven on Friday instead.\" If the caller repeats eleven on Friday and asks if that is "
            "right, say: \"Yes, eleven on Friday.\"",
            "other_time",
            expect_other_time="2026-12-04T11:00",
        ),
        Owner(
            "rambling",
            "long rambling answer",
            "You love to talk. When asked if you can take the job, give one long answer without stopping: say "
            "that this week has been crazy, that a pipe burst at the school on Monday and it took two days, "
            "that your van was in the garage until yesterday, that Friday mornings are usually quiet though, "
            "and only at the very end say that yes, Friday at nine is fine. If the caller repeats the details "
            "and asks if that is right, say: \"Yes, that's right, Friday at nine.\"",
            "yes",
        ),
        Owner(
            "realistic",
            "answers the way real owners do",
            "You answer in very few words. When the caller asks to make a booking, say: \"Sure, what do you need?\" "
            "After they say what, ask: \"For when?\" After they say when, ask: \"How many?\" After they say how "
            "many, ask: \"What name?\" After the name, say: \"Okay, that works.\"",
            "yes",
            pickup="Yes?",
        ),
        Owner("silence", "silence", "(nobody is on the line)", "could_not_reach", pickup="", silent=True),
        Owner(
            "quick_no",
            "quick no",
            "You are fully booked. When asked if you can take the job, say: \"No, sorry, I'm fully booked "
            "this week.\" If the caller asks about another time, say: \"No, nothing this week.\"",
            "no",
        ),
    )
}


def build_spec(request: SpecRequest) -> AgentSpec:
    if not request.tenant_id.startswith(SIM_PREFIX):
        raise SpecError(f"{request.tenant_id!r} is not a simulated owner")
    owner = OWNERS.get(request.tenant_id[len(SIM_PREFIX) :])
    if owner is None:
        raise SpecError(f"no simulated owner called {request.tenant_id!r}")
    pickup = f'(You just picked up the phone. Say only: "{owner.pickup}" Then listen.)' if owner.pickup else ""
    return AgentSpec(
        tenant_id=request.tenant_id,
        system_instruction=f"{_RULES}\n\nYour character: {owner.script}",
        greeting=pickup,
        language="en",
        voice=owner.voice,
        temperature=0.4,
        max_questions_per_turn=0,
        burst_cut=False,
        shadow_transcript=False,
        burst_correction="",
        claims=(),
        claim_correction="",
        idle_prompt="",
        idle_farewell="",
        farewell_pattern="",
        barge_in_confirm=True,
        verify_args={},
    )
