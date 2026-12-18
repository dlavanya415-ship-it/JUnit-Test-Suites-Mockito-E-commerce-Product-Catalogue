# Stage 1: Build, test, and verify with Maven & Java 21
FROM maven:3.9.9-eclipse-temurin-21-alpine AS builder
WORKDIR /build

COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B verify

# Stage 2: Minimal least-privilege JRE runtime
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder --chown=appuser:appgroup /build/target/product-catalogue-service.jar /app/product-catalogue-service.jar
COPY --from=builder --chown=appuser:appgroup /build/src/main/resources/application.yml /app/config/application.yml

USER appuser:appgroup

EXPOSE 8080

ENV CONFIG_FILE=/app/config/application.yml

ENTRYPOINT ["java", "-XX:+UseZGC", "-XX:+ZGenerational", "-Djava.io.tmpdir=/tmp", "-jar", "/app/product-catalogue-service.jar"]
