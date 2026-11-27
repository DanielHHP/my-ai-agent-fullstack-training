FROM public.ecr.aws/docker/library/busybox:1.37.0-musl AS tools

FROM docker.m.daocloud.io/grafana/grafana:13.3.2

USER root
COPY --from=tools /bin/busybox /usr/local/bin/busybox
RUN ln -sf busybox /usr/local/bin/wget

USER 472
EXPOSE 8765
