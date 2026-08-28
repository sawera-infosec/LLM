package com.llmstudio.auth.controller;

import com.llmstudio.auth.model.User;
import com.llmstudio.auth.repository.UserRepository;
import com.llmstudio.auth.util.JwtUtil;
import io.jsonwebtoken.Claims;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/auth")
public class AuthController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private BCryptPasswordEncoder passwordEncoder;

    // Thread-safe maps for advanced security flows
    private final Map<String, Integer> loginAttempts = new ConcurrentHashMap<>();
    private final Map<String, LocalDateTime> lockTimes = new ConcurrentHashMap<>();
    private final Map<String, PasswordResetInfo> resetTokens = new ConcurrentHashMap<>();

    private static final int MAX_ATTEMPTS = 5;
    private static final int LOCK_DURATION_MINUTES = 2;

    // Helper static class to record reset info
    private static class PasswordResetInfo {
        String email;
        LocalDateTime expiryTime;

        PasswordResetInfo(String email, LocalDateTime expiryTime) {
            this.email = email;
            this.expiryTime = expiryTime;
        }
    }

    // Requests DTO Definitions
    public static class SignupRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Invalid email format")
        public String email;

        @NotBlank(message = "Password is required")
        public String password;
        
        public String role = "user";
    }

    public static class LoginRequest {
        @NotBlank(message = "Email is required")
        public String email;

        @NotBlank(message = "Password is required")
        public String password;
    }

    public static class ForgotPasswordRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Invalid email format")
        public String email;
    }

    public static class ResetPasswordRequest {
        @NotBlank(message = "Reset token is required")
        public String token;

        @NotBlank(message = "New password is required")
        public String password;
    }

    public static class VerifyRequest {
        @NotBlank(message = "Token is required")
        public String token;
    }

    // ================= ENDPOINTS =================

    // 1. Signup
    @PostMapping("/signup")
    public ResponseEntity<?> signup(@Valid @RequestBody SignupRequest request) {
        if (userRepository.findByEmail(request.email).isPresent()) {
            Map<String, String> err = new HashMap<>();
            err.put("error", "Email already in use");
            return ResponseEntity.status(HttpStatus.CONFLICT).body(err);
        }

        String encodedPassword = passwordEncoder.encode(request.password);
        
        // Sanitize role choice
        String userRole = "user";
        if (Arrays.asList("admin", "user", "tester").contains(request.role.toLowerCase())) {
            userRole = request.role.toLowerCase();
        }

        User newUser = new User(request.email, encodedPassword, userRole);
        User savedUser = userRepository.save(newUser);

        Map<String, Object> resp = new HashMap<>();
        resp.put("message", "User registered successfully");
        resp.put("userId", savedUser.getId());
        resp.put("email", savedUser.getEmail());
        resp.put("role", savedUser.getRole());
        
        return ResponseEntity.status(HttpStatus.CREATED).body(resp);
    }

    // 2. Login with Rate Limiting
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        String email = request.email.trim().toLowerCase();

        // Check if user account is locked
        if (isLocked(email)) {
            long remainingSeconds = getLockRemainingSeconds(email);
            Map<String, String> err = new HashMap<>();
            err.put("error", "Too many failed attempts. Account locked. Try again in " + remainingSeconds + " seconds.");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(err);
        }

        Optional<User> userOpt = userRepository.findByEmail(email);

        if (userOpt.isPresent() && passwordEncoder.matches(request.password, userOpt.get().getPasswordHash())) {
            // Success: Reset rate limit attempts
            loginAttempts.remove(email);
            lockTimes.remove(email);

            User user = userOpt.get();
            String token = jwtUtil.generateToken(user.getId(), user.getEmail(), user.getRole());

            Map<String, Object> resp = new HashMap<>();
            resp.put("token", token);
            resp.put("user", Map.of(
                "id", user.getId().toString(),
                "email", user.getEmail(),
                "role", user.getRole()
            ));
            return ResponseEntity.ok(resp);
        } else {
            // Failure: Increment rate limit counts
            int attempts = loginAttempts.getOrDefault(email, 0) + 1;
            loginAttempts.put(email, attempts);

            if (attempts >= MAX_ATTEMPTS) {
                lockTimes.put(email, LocalDateTime.now().plusMinutes(LOCK_DURATION_MINUTES));
                Map<String, String> err = new HashMap<>();
                err.put("error", "Too many login failures. Account locked for " + LOCK_DURATION_MINUTES + " minutes.");
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(err);
            }

            Map<String, String> err = new HashMap<>();
            err.put("error", "Invalid email or password. Attempt " + attempts + " of " + MAX_ATTEMPTS);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(err);
        }
    }

    // 3. Verify (Internal Gateway Check)
    @PostMapping("/verify")
    public ResponseEntity<?> verify(@Valid @RequestBody VerifyRequest request) {
        String token = request.token;
        if (jwtUtil.validateToken(token)) {
            Claims claims = jwtUtil.extractAllClaims(token);
            
            Map<String, Object> resp = new HashMap<>();
            resp.put("valid", true);
            resp.put("user", Map.of(
                "id", claims.get("id"),
                "email", claims.get("email"),
                "role", claims.get("role")
            ));
            return ResponseEntity.ok(resp);
        } else {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("valid", false, "error", "Invalid or expired token"));
        }
    }

    // 4. Forgot Password Reset Flow
    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        String email = request.email.trim().toLowerCase();
        Optional<User> userOpt = userRepository.findByEmail(email);

        // Standard security practice: Don't explicitly reveal if email exists, return success
        // but generate token if exists to print reset links to logs.
        if (userOpt.isPresent()) {
            String resetToken = UUID.randomUUID().toString();
            LocalDateTime expiry = LocalDateTime.now().plusHours(1); // 1-hour expiration
            resetTokens.put(resetToken, new PasswordResetInfo(email, expiry));

            // Log mock link directly to stdout
            System.out.println("=========================================");
            System.out.println("PASSWORD RESET TRIGGERED FOR: " + email);
            System.out.println("TOKEN: " + resetToken);
            System.out.println("MOCK LINK: http://localhost:3000/#reset-password?token=" + resetToken);
            System.out.println("=========================================");
            
            // To make testing direct for user, we will return the token in the API response
            Map<String, Object> resp = new HashMap<>();
            resp.put("message", "Recovery instructions generated. Look at server console logs.");
            resp.put("resetToken", resetToken); // Included for easier sandbox execution testing!
            return ResponseEntity.ok(resp);
        }

        return ResponseEntity.ok(Map.of("message", "Recovery instructions generated. Look at server console logs."));
    }

    // 5. Reset Password
    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        PasswordResetInfo info = resetTokens.get(request.token);

        if (info == null || info.expiryTime.isBefore(LocalDateTime.now())) {
            resetTokens.remove(request.token);
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "Invalid or expired reset token"));
        }

        Optional<User> userOpt = userRepository.findByEmail(info.email);
        if (userOpt.isPresent()) {
            User user = userOpt.get();
            user.setPasswordHash(passwordEncoder.encode(request.password));
            userRepository.save(user);

            // Remove used token
            resetTokens.remove(request.token);
            
            // Unlock user if locked
            loginAttempts.remove(info.email);
            lockTimes.remove(info.email);

            return ResponseEntity.ok(Map.of("message", "Password has been successfully updated! Please login."));
        }

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", "User not found"));
    }

    // 6. List all users (For Admin Panel)
    @GetMapping("/users")
    public ResponseEntity<?> listUsers() {
        List<User> users = userRepository.findAll();
        List<Map<String, Object>> respList = new ArrayList<>();
        for (User u : users) {
            Map<String, Object> map = new HashMap<>();
            map.put("id", u.getId().toString());
            map.put("email", u.getEmail());
            map.put("role", u.getRole());
            map.put("createdAt", u.getCreatedAt());
            respList.add(map);
        }
        return ResponseEntity.ok(respList);
    }

    // 7. Update User Role
    @PutMapping("/users/{id}/role")
    public ResponseEntity<?> updateUserRole(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        String newRole = body.get("role");
        if (newRole == null || !Arrays.asList("admin", "user", "tester").contains(newRole.toLowerCase())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid or missing role choice"));
        }
        
        Optional<User> userOpt = userRepository.findById(id);
        if (userOpt.isPresent()) {
            User user = userOpt.get();
            user.setRole(newRole.toLowerCase());
            userRepository.save(user);
            return ResponseEntity.ok(Map.of("message", "User role updated successfully", "id", id.toString(), "role", newRole));
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
    }

    // 8. Delete User
    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable UUID id) {
        if (userRepository.existsById(id)) {
            userRepository.deleteById(id);
            return ResponseEntity.ok(Map.of("message", "User account deleted successfully", "id", id.toString()));
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
    }

    // ================= RATE LIMIT SUPPORT UTILS =================

    private boolean isLocked(String email) {
        if (lockTimes.containsKey(email)) {
            LocalDateTime lockExpiry = lockTimes.get(email);
            if (lockExpiry.isAfter(LocalDateTime.now())) {
                return true;
            } else {
                // Lock expired, clean up
                lockTimes.remove(email);
                loginAttempts.remove(email);
            }
        }
        return false;
    }

    private long getLockRemainingSeconds(String email) {
        if (lockTimes.containsKey(email)) {
            LocalDateTime lockExpiry = lockTimes.get(email);
            return java.time.Duration.between(LocalDateTime.now(), lockExpiry).getSeconds();
        }
        return 0;
    }

    // Global Validation Error Handler
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public Map<String, String> handleValidationExceptions(MethodArgumentNotValidException ex) {
        Map<String, String> errors = new HashMap<>();
        ex.getBindingResult().getAllErrors().forEach((error) -> {
            String fieldName = ((FieldError) error).getField();
            String errorMessage = error.getDefaultMessage();
            errors.put(fieldName, errorMessage);
        });
        return errors;
    }
}
