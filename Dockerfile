FROM busybox:1.37.0@sha256:bdf57e528e45e4433820e045b29b4597825a1c9e38353532d90a01445013f82e

COPY --chmod=0644 extension-argoflow.js /opt/argoflow/extension-argoflow.js

USER 1000:1000
ENTRYPOINT ["/bin/cp", "/opt/argoflow/extension-argoflow.js", "/tmp/extensions/extension-argoflow.js"]
