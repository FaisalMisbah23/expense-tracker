# Expense tracker

A mobile app for tracking income and expenses across several wallets, built with Expo and Firebase.

## Features

- Email sign-up and log-in (Firebase Authentication)
- Wallets with their own balances and images
- Add, edit and delete income and expense transactions, with categories, dates and receipts
- Home card with total balance, income and expenses
- Statistics with weekly, monthly and yearly charts
- Search across transactions
- Profile editing

## Tech

React Native · Expo Router · TypeScript · Firebase Authentication · Cloud Firestore · react-native-gifted-charts · FlashList

## Run locally

```bash
npm install
npx expo start
```

Add your own Firebase project's web config in `config/firebase.ts` before running.
