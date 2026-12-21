FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt /app/requirements.txt
COPY backend/requirements-deploy.txt /app/requirements-deploy.txt
RUN pip install --no-cache-dir -r requirements-deploy.txt
COPY backend/ /app/backend/
COPY templates/ /app/templates/
COPY static/ /app/static/
ENV PORT=8000
ENV TRAVALGO_DB_PATH=/app/data/travalgo.db
RUN mkdir -p /app/data
VOLUME ["/app/data"]
EXPOSE 8000
CMD ["gunicorn", "--chdir", "/app/backend", "--bind", "0.0.0.0:8000", "app:app"]
