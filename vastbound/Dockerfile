FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server ./server
COPY web ./web
ENV VASTBOUND_DATA=/data
EXPOSE 8337
VOLUME /data
CMD ["uvicorn", "server.app:app", "--host", "0.0.0.0", "--port", "8337"]
