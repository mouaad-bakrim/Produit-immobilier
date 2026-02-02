"""
Configuration module - Exports des configurations
"""
from .config_env import Settings

settings = Settings()

__all__ = ["settings", "Settings"]
