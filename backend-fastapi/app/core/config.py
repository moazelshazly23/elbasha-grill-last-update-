from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "EL BASHA GRILL Cloud API"
    APP_ENV: str = "development"
    DATABASE_URL: str = "postgresql+psycopg://elbasha_user:elbasha_secure_pass@localhost:5432/elbasha_pos"
    JWT_SECRET: str = "change-this-in-production-to-a-64-char-random-secret"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 240
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    FIREBASE_CREDENTIALS_PATH: str = ""
    CORS_ORIGINS: str = "*"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
