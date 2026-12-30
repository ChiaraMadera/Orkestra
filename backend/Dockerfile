# syntax=docker/dockerfile:1

FROM maven:3.10.2-eclipse-temurin-27-alpine AS build
WORKDIR /build

COPY pom.xml .
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -q clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S orkestra && adduser -S orkestra -G orkestra \
    && mkdir -p /app/data && chown -R orkestra:orkestra /app

COPY --from=build /build/target/agentesIA-*.jar /app/app.jar

USER orkestra
EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
