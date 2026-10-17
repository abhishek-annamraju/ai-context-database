#!/usr/bin/env bash
# Restart the production server on port 3100 (used for e2e checks).
PIDFILE=/tmp/ctx-next.pid
[ -f $PIDFILE ] && kill "$(cat $PIDFILE)" 2>/dev/null
for p in $(ps -eo pid,args | awk '/next-server|next start -p 3100/ && !/awk/ {print $1}'); do kill "$p" 2>/dev/null; done
sleep 1
CONTEXT_DB_OFFLINE=${CONTEXT_DB_OFFLINE:-1} nohup npx next start -p 3100 > ${LOG:-/tmp/ctx-next.log} 2>&1 &
echo $! > $PIDFILE
for i in $(seq 1 30); do curl -s -o /dev/null localhost:3100/login && break; sleep 0.5; done
echo "server up"
