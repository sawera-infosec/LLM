# Stage 1: Compile and Package the application
FROM maven:3.8.5-openjdk-17-slim AS build
WORKDIR /app

# Cache dependencies
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Copy source and build
COPY src ./src
RUN mvn clean package -DskipTests -B

# Stage 2: Run the application
FROM openjdk:17-jdk-slim
WORKDIR /app

# Copy JAR from build stage
COPY --from=build /app/target/auth-service-1.0.0.jar auth-service.jar

EXPOSE 8001

# Run Java Spring Boot jar
CMD ["java", "-jar", "auth-service.jar"]
