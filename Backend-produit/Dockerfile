# Dockerfile pour le backend FastAPI - Business Plan Simulator
FROM python:3.11-slim

# Définir le répertoire de travail
WORKDIR /app

# Installer les dépendances système nécessaires
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    curl \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Copier le fichier requirements.txt d'abord (pour optimiser le cache Docker)
COPY requirements.txt .

# Installer les dépendances Python
RUN pip install --no-cache-dir --timeout 1000 -r requirements.txt

# Copier tout le code source
COPY . .

# Exposer le port (sera configuré via API_PORT)
EXPOSE 8000

# Commande de démarrage
CMD ["python", "start.py"]
