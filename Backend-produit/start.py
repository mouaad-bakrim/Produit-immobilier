"""
Script de démarrage simple pour le backend
"""
import os
import uvicorn

if __name__ == "__main__":
    # Désactiver reload en production (Docker)
    reload = os.getenv("ENVIRONMENT", "development") == "development"
    port = int(os.getenv("API_PORT", "8888"))
    
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=port,
        reload=reload,
        log_level="info"
    )
