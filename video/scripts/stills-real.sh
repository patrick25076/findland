#!/bin/bash
# Cuts one clean, fully drawn frame per step from the real time recording and crops the black bars (page area is 1920x852 at y=92).
# Times were chosen by looking at labelled probe sheets (scripts/probe.py): no blank, half loaded or mid scroll frame.
V=out/screen-real.mp4
D=public/real
mkdir -p $D
i=1
for t in 4.0 8.7 20.0 26.0 33.0 40.6 46.0; do
  ffmpeg -v error -y -ss $t -i $V -frames:v 1 -vf "crop=1920:852:0:92" $D/shot$i.png
  i=$((i+1))
done
ls -la $D
