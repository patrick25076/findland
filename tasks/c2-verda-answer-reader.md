owner: Patrick's agent (c2)
status: doing
folders: src/verda
on the demo path: step 2 (reads the owner's answer). Also our entry for the Verda bounty.

## What
The real AnswerReader on Verda Inference (works like the OpenAI API, base address
`https://inference.verda.com/v1`, key `VERDA_API_KEY`). Input: what the owner said or typed. Output through
a tool call: yes, no, or another time with the time. If Verda is slow or down, fall back to Claude and log
which one answered. Not tested by us before today: check the model list first.

## Proof it works
A script sends 6 owner answers ("yes that works", "no we are full", "can they come at 11 instead", and three
messy ones) and prints the structured result and the time each took. The log shows the call went to Verda.

## Result
