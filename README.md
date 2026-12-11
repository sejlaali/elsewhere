# Elsewhere

An early Next.js + TypeScript prototype for finding destinations that fit a travel month, budget, and seasonal preferences.

## Getting started

Install dependencies with `npm install`, then run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The destination cards currently use clearly labeled sample data. Live airfare, weather, holidays, and accommodation pricing still need data providers.

## Seasonal fit (planned)

The current month selection does not filter destinations. For a real season ranking, evaluate climate normals for the selected travel window and apply the traveler's temperature and rainfall preferences first. Flag destinations with monsoon or unusually heavy-rain risk, then rank the remaining places using fare availability, estimated stay costs, local holidays or events, and the traveler's budget and interests. Show the evidence and tradeoffs behind every score. Do not treat the hard-coded sample scores in the prototype as real recommendations.

## Stack

- Next.js App Router
- React
- TypeScript

