package org.example.config;

import org.example.security.JwtAuthFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtAuthFilter) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)          // stateless API, no cookies
                .cors(Customizer.withDefaults())                // rules live in WebConfig
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        // Spring re-dispatches denied requests to /error; without this a 403 turns into a 401
                        .requestMatchers("/error").permitAll()
                        // Delete-impact info is admin only (must precede the public single-segment GETs' neighbours)
                        .requestMatchers(HttpMethod.GET, "/api/movies/*/impact", "/api/functions/*/impact").hasRole("ADMIN")
                        // Public cartelera
                        .requestMatchers(HttpMethod.GET, "/api/movies", "/api/movies/*", "/api/functions").permitAll()
                        // Admin only
                        .requestMatchers("/api/users/**", "/api/tickets/summary").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/movies", "/api/functions/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/movies/*/poster/refresh", "/api/movies/posters/backfill").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/movies/*", "/api/functions/*").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/movies/*", "/api/functions/*").hasRole("ADMIN")
                        .requestMatchers("/api/rooms/**").hasRole("ADMIN")
                        // Everything else (buy, my tickets) needs a valid login
                        .anyRequest().authenticated())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
