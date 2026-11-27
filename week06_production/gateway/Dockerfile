# syntax=docker/dockerfile:1.7

FROM public.ecr.aws/docker/library/python:3.12-slim

ARG PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN useradd --create-home --uid 10001 litellm

COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --index-url "$PIP_INDEX_URL" --requirement /tmp/requirements.txt \
    && rm /tmp/requirements.txt

COPY monitoring-requirements.txt /tmp/monitoring-requirements.txt
RUN pip install --no-cache-dir --index-url "$PIP_INDEX_URL" --requirement /tmp/monitoring-requirements.txt \
    && rm /tmp/monitoring-requirements.txt

USER litellm
EXPOSE 4000
STOPSIGNAL SIGTERM

ENTRYPOINT ["litellm"]
CMD ["--config", "/app/config/config.yaml", "--host", "0.0.0.0", "--port", "4000", "--num_workers", "1"]
