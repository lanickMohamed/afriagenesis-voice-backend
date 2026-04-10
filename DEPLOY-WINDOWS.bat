@echo off
title AfrIAgenesis — Deploiement automatique
color 0A

echo.
echo ================================================
echo   AFRIAGENESIS VOICE AI — DEPLOIEMENT
echo ================================================
echo.

:: Verifier Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERREUR: Node.js non trouve. Installe-le sur nodejs.org
    pause
    exit
)
echo [OK] Node.js detecte

:: Installer Vercel CLI si absent
vercel --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Installation de Vercel CLI...
    npm install -g vercel
)
echo [OK] Vercel CLI pret

echo.
echo ETAPE 1: Connexion a Vercel
echo    (Un navigateur va s'ouvrir - connecte-toi avec ton email)
echo.
vercel login

echo.
echo ETAPE 2: Deploiement du backend...
vercel deploy --prod --yes

echo.
echo ETAPE 3: Creation de l'assistant Vapi...
node scripts/setup-vapi.js

echo.
echo ================================================
echo   DEPLOIEMENT TERMINE !
echo   Consulte deployment-report.json pour les URLs
echo ================================================
echo.
pause
