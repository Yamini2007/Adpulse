FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY . .
RUN mvn -B package
FROM eclipse-temurin:21-jre
COPY --from=build /app/target/backend-1.0.0.jar /app.jar
CMD ["java","-jar","/app.jar"]
