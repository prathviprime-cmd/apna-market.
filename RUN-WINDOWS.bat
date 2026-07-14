@echo off
title Apna Market
if not exist node_modules (
  echo Installing required packages...
  call npm install
)
echo Starting Apna Market at http://localhost:5000
start http://localhost:5000
npm start
pause
