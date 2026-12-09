# gRPC API

The service contract lives in [`proto/castle/v1/solver.proto`](../proto/castle/v1/solver.proto). The Node client loads it at runtime, so there is no generated code to keep in sync in this repo.

## Run the service

```bash
node dist/cli.js serve --listen 0.0.0.0:50051
```

Options:

| Flag            | Default         | Meaning                            |
| --------------- | --------------- | ---------------------------------- |
| `--listen`      | `0.0.0.0:50051` | Bind address                       |
| `--chrome`      | platform Chrome | Chrome/Chromium binary             |
| `--proxy`       | none            | Default HTTP proxy for every login |
| `--timeout`     | `120`           | Per-login timeout in seconds       |
| `--workers`     | `2`             | Simultaneous Chrome instances      |
| `--no-headless` | headless        | Show the window                    |

Health check:

```bash
node dist/cli.js health --addr localhost:50051
```

## The contract

```proto
syntax = "proto3";
package castle.v1;
option go_package = "github.com/vaproh/castle-solver/gen/castle/v1;castlev1";

service CastleSolver {
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Health(HealthRequest) returns (HealthResponse);
}

message LoginRequest {
  string login = 1;
  string password = 2;
  string proxy = 3;
  bool headed = 4;
  string chrome_path = 5;
  int32 timeout_seconds = 6;
}

message LoginResponse {
  string status = 1;
  string auth_token = 2;
  string ct0 = 3;
  string twid = 4;
  string message = 5;
  string snippet = 6;
  int64 elapsed_ms = 7;
}
```

`headed` shows the window; the service's `--headless` default applies otherwise. Empty per-request fields fall back to the service options.

## grpcurl

```bash
grpcurl -plaintext \
  -d '{"login":"your_handle","password":"your_password"}' \
  localhost:50051 castle.v1.CastleSolver/Login
```

Response:

```json
{
  "status": "OK",
  "authToken": "…",
  "ct0": "…",
  "twid": "u%3D123",
  "message": "session captured",
  "snippet": "",
  "elapsedMs": "21000"
}
```

## Node

```ts
import { SolverClient } from 'castle-solver';

const client = new SolverClient('localhost:50051');
try {
  const result = await client.login('your_handle', 'your_password', {
    headless: true,
  });
  console.log(result.status, result.authToken, result.ct0);
} finally {
  client.close();
}
```

Or with the `grpc-js` client directly, loading the proto with `@grpc/proto-loader`.

## Go

Generate from the proto with `protoc`:

```bash
protoc -I proto \
  --go_out=. --go_opt=module=github.com/vaproh/castle-solver \
  --go-grpc_out=. --go-grpc_opt=module=github.com/vaproh/castle-solver \
  proto/castle/v1/solver.proto
```

Then:

```go
conn, err := grpc.NewClient("localhost:50051",
    grpc.WithTransportCredentials(insecure.NewCredentials()))
if err != nil {
    return err
}
defer conn.Close()

client := castlev1.NewCastleSolverClient(conn)
res, err := client.Login(ctx, &castlev1.LoginRequest{
    Login:    "your_handle",
    Password: "your_password",
})
if err != nil {
    return err
}
fmt.Println(res.Status, res.AuthToken, res.Ct0)
```

The checker can call this service directly. The checker's `xcheck` package already understands the cookie output; the service only returns the session.

## Python

```python
import grpc
from castle.v1 import solver_pb2, solver_pb2_grpc

with grpc.insecure_channel("localhost:50051") as channel:
    stub = solver_pb2_grpc.CastleSolverStub(channel)
    res = stub.Login(solver_pb2.LoginRequest(
        login="your_handle",
        password="your_password",
    ))
    print(res.status, res.auth_token, res.ct0)
```

Generate the stubs with `python -m grpc_tools.protoc -I proto --python_out=. --grpc_python_out=. proto/castle/v1/solver.proto`.

## Errors

| gRPC code          | When                           |
| ------------------ | ------------------------------ |
| `INVALID_ARGUMENT` | `login` or `password` is empty |
| `INTERNAL`         | The browser engine threw       |
| `UNAVAILABLE`      | The service is not running     |

A _login_ failure is **not** a gRPC error. It is a normal response with a terminal status such as `BAD_PASSWORD`; check `status`, not the gRPC code.
