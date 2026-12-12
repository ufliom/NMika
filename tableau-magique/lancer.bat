@echo off
rem Tableau magique : double-clique sur ce fichier pour lancer le tableau (Windows).
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
title Tableau magique

where claude >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Claude Code n'est pas installe ^(il sert a utiliser ton abonnement Claude^).
  echo  Ouvre PowerShell et colle :   irm https://claude.ai/install.ps1 ^| iex
  echo  Puis tape  claude  une fois pour te connecter, et relance ce fichier.
  echo  ^(Sans lui, seule la demo marche.^)
  echo.
)

where py >nul 2>nul
if not errorlevel 1 (
  py -3 server.py
  goto fin
)
where python >nul 2>nul
if not errorlevel 1 (
  python server.py
  goto fin
)
echo.
echo  Python n'est pas installe. Installe-le depuis https://www.python.org/downloads/
echo  ^(coche "Add python.exe to PATH"^), puis relance ce fichier.
:fin
echo.
pause
