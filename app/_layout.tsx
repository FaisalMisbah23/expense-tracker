import { AuthProvider } from '@/contexts/authContext'
import { Stack } from 'expo-router'
import React from 'react'
import { StyleSheet } from 'react-native'

const RootStack = () => {
    return (
        <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen
                name='(modals)/profileModal'
                options={{ presentation: "modal" }}
            />
            <Stack.Screen
                name='(modals)/walletModal'
                options={{ presentation: "modal" }}
            />
            <Stack.Screen
                name='(modals)/transactionModal'
                options={{ presentation: "modal" }}
            />
        </Stack>
    )
}

export default function RootLayout() {
    return (
        <AuthProvider>
            <RootStack />
        </AuthProvider>
    )
}

const styles = StyleSheet.create({})