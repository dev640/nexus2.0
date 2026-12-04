# ---- dependencies: cached layer for Maven downloads ----
FROM maven:3.9-eclipse-temurin-21 AS deps
WORKDIR /app
COPY pom.xml .
RUN mvn -B dependency:go-offline

# Tests are not a build stage on purpose. The migration, schema and two-company
# tests start Postgres through Testcontainers, which needs a Docker daemon this
# build cannot reach; CI runs `mvn test` on the runner instead and keeps the
# image build below as the packaging check.

# ---- build: package the runnable jar ----
FROM deps AS build
WORKDIR /app
COPY src ./src
RUN mvn -B package -DskipTests

# ---- runtime ----
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/backend-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080

# Memory limits are explicit because the container has 512 MB and nothing here
# used to bound them: -Xmx defaulted to a quarter of the container, Metaspace was
# unbounded, and the two grew into each other until the JVM threw
# java.lang.OutOfMemoryError: Metaspace. That error does not kill the process —
# it surfaces as a 500 on every dispatched request until the instance is
# restarted, which is how the whole app (wiki, AI, lists) went down at once.
#
#   -Xmx256m               a quarter of RAM was too little for Hibernate + SSE
#   -XX:MaxMetaspaceSize   a hard ceiling, so class metadata cannot eat the heap
#   -Xss512k               request threads are cheap here, and each stack is real
#   -XX:ReservedCodeCacheSize  keeps JIT code out of the same budget
#   -XX:+ExitOnOutOfMemoryError  if it happens anyway, die and let the platform
#                            restart a clean JVM instead of serving 500s forever
ENTRYPOINT ["java", "-Xmx256m", "-XX:MaxMetaspaceSize=160m", "-Xss512k", "-XX:ReservedCodeCacheSize=64m", "-XX:+ExitOnOutOfMemoryError", "-jar", "app.jar"]
